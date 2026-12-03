// Adobe Stock Auto Image Trace & Transparent Hole Cleanup (v2)
// Created by Alip Saefulloh (https://github.com/alipsaefulloh/adobestock-bot)

// === PENGATURAN UTAMA ===
var TRACE_MODE = "COLOR";       // "COLOR" untuk ikon berwarna, "MONO" untuk 1 warna hitam
var REMOVE_ALL_WHITE = true;    // true = lubang putih bolong transparan; false = hanya hapus background luar
var MIN_PATH_AREA = 6;          // Batas minimal luas path (pt^2) untuk menyapu serpihan mikro sisa Pathfinder
var QUIT_WHEN_DONE = true;      // Otomatis tutup Illustrator setelah selesai agar Python lanjut

var baseFolder = File($.fileName).parent;
var inputFolder = new Folder(baseFolder + "/01_raw_png");
var outputFolder = new Folder(baseFolder + "/02_clean_eps");
var doneFlag = new File(baseFolder + "/.trace_done");

if (doneFlag.exists) {
    doneFlag.remove();
}

if (!outputFolder.exists) {
    outputFolder.create();
}

var files = inputFolder.getFiles(/\.(png|jpg|jpeg)$/i);

if (files.length > 0) {
    app.userInteractionLevel = UserInteractionLevel.DONTDISPLAYALERTS;

    for (var i = 0; i < files.length; i++) {
        processFileSafe(files[i]);
    }
}

// Tulis sinyal selesai untuk Python sebelum Illustrator ditutup
doneFlag.open("w");
doneFlag.write("ok");
doneFlag.close();

if (QUIT_WHEN_DONE) {
    app.quit();
}

function processFileSafe(fileObj) {
    var doc = null;
    try {
        doc = app.documents.add(DocumentColorSpace.RGB, 2000, 2000);
        var placed = doc.placedItems.add();
        placed.file = fileObj;

        var traced = placed.trace();
        var opts = traced.tracing.tracingOptions;

        if (TRACE_MODE === "MONO") {
            opts.tracingMode = TracingModeType.TRACINGMODEBLACKANDWHITE;
            opts.threshold = 135;
            opts.paths = 45;
            opts.corners = 50;
            opts.noise = 30;
            opts.ignoreWhite = true;
        } else {
            opts.tracingMode = TracingModeType.TRACINGMODECOLOR;
            if (typeof TracingColorType !== "undefined") {
                opts.colorType = TracingColorType.TRACINGLIMITEDCOLOR;
            }
            if (typeof TracingMethodType !== "undefined") {
                opts.tracingMethod = TracingMethodType.TRACINGMETHODABUTTING;
            }
            opts.maxColors = 6;
            opts.paths = 50;
            opts.corners = 75;
            opts.noise = 25;
            opts.ignoreWhite = false;
        }

        app.redraw();
        var groupItem = traced.tracing.expandTracing();

        if (TRACE_MODE === "COLOR") {
            // 1. Hapus kotak putih background luar terlebih dahulu
            var outerW = groupItem.width;
            var outerH = groupItem.height;
            cleanContainer(groupItem, outerW, outerH, true);

            // 2. Potong lapisan bertumpuk dengan Pathfinder Merge agar lubang putih tembus transparan
            doc.selection = null;
            groupItem.selected = true;
            app.executeMenuCommand("Live Pathfinder Merge");
            app.executeMenuCommand("expandStyle");

            if (doc.selection && doc.selection.length > 0) {
                groupItem = doc.selection[0];
            }

            // 3. Hapus semua sisa warna putih di dalam lubang + path kosong sisa Pathfinder
            if (REMOVE_ALL_WHITE) {
                cleanContainer(groupItem, 0, 0, false);
            }

            // 4. Sapu bersih serpihan vektor mikro (< MIN_PATH_AREA) agar lolos kurasi Quality Issues
            removeSlivers(groupItem);
        } else {
            cleanContainer(groupItem, 0, 0, false);
            removeSlivers(groupItem);
        }

        // Skalakan proporsional ke 1600px (80% artboard) dan ratakan ke tengah
        if (groupItem.width > 0 && groupItem.height > 0) {
            var maxSide = Math.max(groupItem.width, groupItem.height);
            var scaleFactor = (1600 / maxSide) * 100;
            groupItem.resize(scaleFactor, scaleFactor, true, true, true, true, scaleFactor);

            var ab = doc.artboards[0].artboardRect;
            var abCenterX = (ab[0] + ab[2]) / 2;
            var abCenterY = (ab[1] + ab[3]) / 2;

            groupItem.left = abCenterX - (groupItem.width / 2);
            groupItem.top = abCenterY + (groupItem.height / 2);
        }

        // Simpan ke Illustrator 10 EPS
        var baseName = fileObj.name.replace(/\.[^\.]+$/, "");
        var outFile = new File(outputFolder + "/" + baseName + ".eps");

        var epsOpts = new EPSSaveOptions();
        epsOpts.compatibility = Compatibility.ILLUSTRATOR10;
        epsOpts.preview = EPSPreview.COLORTIFF;
        epsOpts.embedLinkedFiles = false;
        epsOpts.includeDocumentThumbnails = true;
        epsOpts.cmykPostScript = false;
        epsOpts.postScript = EPSPostScriptLevelEnum.LEVEL2;

        doc.saveAs(outFile, epsOpts);
    } catch (e) {
        // Jika satu gambar korup/gagal, lewati tanpa menghentikan batch berikutnya
    } finally {
        if (doc !== null) {
            try {
                doc.close(SaveOptions.DONOTSAVECHANGES);
            } catch (closeErr) {}
        }
    }
}

function cleanContainer(container, outerW, outerH, outerOnly) {
    var i, j, p, cp;

    for (i = container.pathItems.length - 1; i >= 0; i--) {
        p = container.pathItems[i];
        if (shouldRemovePath(p, outerW, outerH, outerOnly)) {
            p.remove();
        }
    }

    for (i = container.compoundPathItems.length - 1; i >= 0; i--) {
        cp = container.compoundPathItems[i];
        for (j = cp.pathItems.length - 1; j >= 0; j--) {
            if (shouldRemovePath(cp.pathItems[j], outerW, outerH, outerOnly)) {
                cp.pathItems[j].remove();
            }
        }
    }

    for (i = container.groupItems.length - 1; i >= 0; i--) {
        cleanContainer(container.groupItems[i], outerW, outerH, outerOnly);
    }
}

function shouldRemovePath(p, outerW, outerH, outerOnly) {
    if (!p.filled && !p.stroked) return true;
    if (!p.filled) return false;

    if (TRACE_MODE === "MONO") {
        var black = new RGBColor();
        black.red = 0;
        black.green = 0;
        black.blue = 0;
        p.fillColor = black;
        return false;
    }

    if (p.fillColor.typename === "RGBColor") {
        var c = p.fillColor;
        var isWhite = (c.red > 245 && c.green > 245 && c.blue > 245);
        if (!isWhite) return false;

        if (outerOnly) {
            return (Math.abs(p.width - outerW) < 5 && Math.abs(p.height - outerH) < 5);
        }
        return true;
    }
    return false;
}

function removeSlivers(container) {
    var i, p;
    for (i = container.pathItems.length - 1; i >= 0; i--) {
        p = container.pathItems[i];
        if (p.filled && Math.abs(p.area) < MIN_PATH_AREA) {
            p.remove();
        }
    }
    for (i = container.groupItems.length - 1; i >= 0; i--) {
        removeSlivers(container.groupItems[i]);
    }
}