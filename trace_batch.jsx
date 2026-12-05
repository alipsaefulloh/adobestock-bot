// Adobe Stock Auto Image Trace & Transparent Hole Cleanup (Final)
// Created by Alip Saefulloh (https://github.com/alipsaefulloh/adobestock-bot)

#target illustrator
app.userInteractionLevel = UserInteractionLevel.DONTDISPLAYALERTS;

// === KONFIGURASI TRACE ===
var TRACE_MODE = "COLOR";        // "COLOR" (maks 10 warna solid) atau "MONO" (hitam-putih)
var REMOVE_ALL_WHITE = true;     // true = hapus background putih & lubangi area putih dalam objek
var ARTBOARD_SIZE = 2000;        // Ukuran kanvas EPS (px/pt)
var TARGET_ICON_SIZE = 1600;     // Ukuran sisi terpanjang ikon di dalam kanvas
var MIN_SPECK_AREA = 6;          // Hapus serpihan vektor mikro di bawah 6 pt^2

var scriptFile = new File($.fileName);
var baseFolder = scriptFile.parent;
var rawFolder = new Folder(baseFolder.fsName + "/01_raw_png");
var epsFolder = new Folder(baseFolder.fsName + "/02_clean_eps");
var doneFlag = new File(baseFolder.fsName + "/.trace_done");
var errFlag = new File(baseFolder.fsName + "/.trace_error");

function isValidImage(fileObj) {
    if (!(fileObj instanceof File)) return false;
    var name = fileObj.name.toLowerCase();
    return (
        name.indexOf(".png", name.length - 4) !== -1 ||
        name.indexOf(".jpg", name.length - 4) !== -1 ||
        name.indexOf(".jpeg", name.length - 5) !== -1
    );
}

function getBaseName(fileName) {
    var dotIdx = fileName.lastIndexOf(".");
    return dotIdx > 0 ? fileName.substring(0, dotIdx) : fileName;
}

function isNearWhite(color) {
    if (!color) return false;
    var type = color.typename;
    if (type === "RGBColor") {
        return color.red >= 242 && color.green >= 242 && color.blue >= 242;
    }
    if (type === "GrayColor") {
        return color.gray <= 5;
    }
    if (type === "CMYKColor") {
        return color.cyan <= 3 && color.magenta <= 3 && color.yellow <= 3 && color.black <= 3;
    }
    if (type === "SpotColor") {
        return isNearWhite(color.spot.color);
    }
    return false;
}

function collectVectorItems(container, result) {
    for (var i = 0; i < container.pageItems.length; i++) {
        var item = container.pageItems[i];
        if (item.typename === "PathItem" || item.typename === "CompoundPathItem") {
            result.push(item);
        } else if (item.typename === "GroupItem") {
            collectVectorItems(item, result);
        }
    }
}

function getSamplePath(item) {
    if (item.typename === "PathItem") {
        return item;
    }
    if (item.typename === "CompoundPathItem" && item.pathItems.length > 0) {
        return item.pathItems[0];
    }
    return null;
}

function getTotalArea(item) {
    if (item.typename === "PathItem") {
        return Math.abs(item.area);
    }
    if (item.typename === "CompoundPathItem") {
        var total = 0;
        for (var i = 0; i < item.pathItems.length; i++) {
            total += Math.abs(item.pathItems[i].area);
        }
        return total;
    }
    return 0;
}

function processSingleImage(imgFile, outEpsFile) {
    var doc = app.documents.add(DocumentColorSpace.RGB, ARTBOARD_SIZE, ARTBOARD_SIZE);

    try {
        var placed = doc.placedItems.add();
        placed.file = imgFile;

        var pluginItem = placed.trace();
        var opts = pluginItem.tracing.tracingOptions;

        if (TRACE_MODE === "MONO") {
            opts.tracingMode = TracingModeType.TRACINGMODEBLACKANDWHITE;
            opts.threshold = 128;
            opts.ignoreWhite = true;
        } else {
            opts.tracingMode = TracingModeType.TRACINGMODECOLOR;
            opts.maxColors = 10;
        }

        try {
            opts.colorFidelity = 100;
            opts.pathFidelity = 65;
            opts.cornerFidelity = 85;
            opts.noise = 25;
            opts.fills = true;
            opts.strokes = false;
            opts.snapCurveToLines = true;
        } catch (optErr) {}

        var expandedGroup = pluginItem.tracing.expandTracing();

        if (TRACE_MODE === "COLOR" && REMOVE_ALL_WHITE) {
            doc.selection = null;
            expandedGroup.selected = true;
            app.executeMenuCommand("Live Pathfinder Merge");
            app.executeMenuCommand("expandStyle");
        }

        var allItems = [];
        collectVectorItems(doc, allItems);

        for (var i = allItems.length - 1; i >= 0; i--) {
            var item = allItems[i];
            try {
                var sample = getSamplePath(item);
                if (!sample) {
                    item.remove();
                    continue;
                }
                if (!sample.filled && !sample.stroked) {
                    item.remove();
                    continue;
                }
                if (REMOVE_ALL_WHITE && sample.filled && isNearWhite(sample.fillColor)) {
                    item.remove();
                    continue;
                }
                if (getTotalArea(item) < MIN_SPECK_AREA) {
                    item.remove();
                    continue;
                }
            } catch (itemErr) {
                try { item.remove(); } catch (e2) {}
            }
        }

        var cleanItems = [];
        collectVectorItems(doc, cleanItems);

        if (cleanItems.length > 0) {
            var masterGroup = doc.groupItems.add();
            for (var k = cleanItems.length - 1; k >= 0; k--) {
                cleanItems[k].move(masterGroup, ElementPlacement.PLACEATBEGINNING);
            }

            var w = masterGroup.width;
            var h = masterGroup.height;
            var maxSide = Math.max(w, h);

            if (maxSide > 0) {
                var scalePercent = (TARGET_ICON_SIZE / maxSide) * 100;
                masterGroup.resize(scalePercent, scalePercent);
            }

            var abRect = doc.artboards[0].artboardRect;
            var abCenterX = (abRect[0] + abRect[2]) / 2;
            var abCenterY = (abRect[1] + abRect[3]) / 2;

            masterGroup.left = abCenterX - (masterGroup.width / 2);
            masterGroup.top = abCenterY + (masterGroup.height / 2);
        }

        var epsOpts = new EPSSaveOptions();
        epsOpts.compatibility = Compatibility.ILLUSTRATOR10;
        epsOpts.preview = EPSPreview.COLORTIFF;
        epsOpts.embedAllFonts = false;
        epsOpts.embedLinkedFiles = false;
        epsOpts.includeDocumentThumbnails = true;
        epsOpts.cmykPostScript = false;
        epsOpts.postScript = EPSPostScriptLevelEnum.LEVEL2;

        doc.saveAs(outEpsFile, epsOpts);
    } finally {
        doc.close(SaveOptions.DONOTSAVECHANGES);
    }
}

function main() {
    if (errFlag.exists) {
        errFlag.remove();
    }
    if (!epsFolder.exists) {
        epsFolder.create();
    }

    if (rawFolder.exists) {
        var files = rawFolder.getFiles();
        for (var i = 0; i < files.length; i++) {
            var f = files[i];
            if (!isValidImage(f)) continue;

            var baseName = getBaseName(f.name);
            var outEps = new File(epsFolder.fsName + "/" + baseName + ".eps");

            if (outEps.exists) continue;

            processSingleImage(f, outEps);
        }
    }
}

try {
    main();
} catch (err) {
    errFlag.open("w");
    errFlag.write("Line " + err.line + ": " + err.message);
    errFlag.close();
} finally {
    doneFlag.open("w");
    doneFlag.write("done");
    doneFlag.close();
    app.quit();
}