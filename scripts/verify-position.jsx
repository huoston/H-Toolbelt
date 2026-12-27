/**
 * Author: Dr. Huoston Rodrigues
 * Website: https://huoston.art/
 * Email: hello@huoston.art
 * License: GPL-3.0-or-later
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
// Run once from File > Scripts in an empty, unsaved project.
// The panel owns inspection and Apply. These buttons only read the fixture.
(function () {
    var root = File($.fileName).parent.parent;
    var title = "H-Toolbelt Position test";
    var project = app.project;
    var linear = KeyframeInterpolationType.LINEAR;
    var bezier = KeyframeInterpolationType.BEZIER;
    var comp, layer, p, before, result;
    function requireState(ok, message) {
        if (!ok) throw new Error(message);
    }
    function side(i, incoming) {
        var type = incoming ? p.keyInInterpolationType(i) : p.keyOutInterpolationType(i);
        var ease = incoming ? p.keyInTemporalEase(i) : p.keyOutTemporalEase(i);
        var label = "K" + i + (incoming ? " in" : " out");
        requireState(type === linear || type === bezier, label + " unexpected interpolation");
        var kind = type === linear ? "LINEAR" : "BEZIER";
        if ((i === 1 && incoming) || (i === 3 && !incoming)) {
            if (ease === null || ease === undefined || ease.length === 0) return [kind, "unused"];
        }
        requireState(ease && ease.length === 1 && ease[0], label + " missing ease");
        var speed = ease[0].speed, influence = ease[0].influence;
        requireState(typeof speed === "number" && isFinite(speed) &&
            typeof influence === "number" && influence >= 0.1 && influence <= 100, label + " invalid ease");
        return [kind, speed, influence];
    }
    function snapshot() {
        requireState(app.project === project && !project.file && project.numItems === 1 &&
            project.activeItem === comp && comp.numLayers === 1 && comp.layer(1) === layer &&
            layer.matchName === "ADBE Vector Layer" && layer.threeDLayer === false &&
            p.matchName === "ADBE Position" && p.isSpatial && p.isSeparationLeader &&
            !p.dimensionsSeparated && p.numKeys === 3 && p.expression === "", "Fixture changed");
        var keys = [];
        for (var i = 1; i <= 3; i++) {
            keys.push({
                time: p.keyTime(i), value: p.keyValue(i), selected: p.keySelected(i), label: p.keyLabel(i),
                inPath: p.keyInSpatialTangent(i), outPath: p.keyOutSpatialTangent(i),
                spatialAuto: p.keySpatialAutoBezier(i), spatialLinked: p.keySpatialContinuous(i),
                roving: p.keyRoving(i), auto: p.keyTemporalAutoBezier(i), linked: p.keyTemporalContinuous(i),
                incoming: side(i, true), outgoing: side(i, false)
            });
        }
        return keys;
    }
    function compare(actual, expected, label) {
        if (expected instanceof Array) {
            requireState(actual instanceof Array && actual.length === expected.length, label + " size");
            for (var j = 0; j < expected.length; j++) compare(actual[j], expected[j], label + "[" + j + "]");
        } else {
            requireState(actual === expected, label + " expected " + expected + ", got " + actual);
        }
    }
    function verify(applied) {
        var now = snapshot();
        for (var k = 0; k < 3; k++) {
            for (var field in before[k]) {
                if (!before[k].hasOwnProperty(field)) continue;
                var value = now[k][field], label = "K" + (k + 1) + " " + field;
                if (applied && ((k === 0 && field === "outgoing") || (k === 1 && field === "incoming"))) {
                    requireState(value[0] === "BEZIER" && Math.abs(value[1]) < 0.00001 &&
                        Math.abs(value[2] - 45) < 0.0001, label + " expected BEZIER/0/45, got " + value);
                } else compare(value, before[k][field], label);
            }
        }
    }
    function report(message) {
        result.text += message + "\n";
        try {
            if (!app.preferences.getPrefAsLong("Main Pref Section", "Pref_SCRIPTING_FILE_NETWORK_SECURITY")) return;
            var dir = Folder(root.fsName + "/LOCAL_DIAGNOSTICS");
            if (!dir.exists || !File(root.fsName + "/dist/cep/jsx/index.js").exists) return;
            var file = File(dir.fsName + "/P21-FIX3-native.txt");
            file.encoding = "UTF-8";
            if (file.open("a")) {
                try { file.writeln(message); } finally { file.close(); }
            }
        } catch (_) {}
    }
    try {
        requireState(/^27\.0\.1\b|^27\.0\.1x/.test(app.version), "Expected After Effects 27.0.1");
        requireState(project && !project.file && project.numItems === 0, "Use an empty, unsaved project");
        requireState(linear !== undefined && bezier !== undefined && linear !== bezier, "Missing interpolation types");
        var win = new Window("palette", title);
        result = win.add("edittext", undefined, "", { multiline: true, readonly: true });
        result.preferredSize = [475, 135];
        var checkApply = win.add("button", undefined, "Check panel Apply");
        var checkUndo = win.add("button", undefined, "Check one Undo");
        checkUndo.enabled = false;
        app.beginUndoGroup("Create disposable Position test");
        try {
            comp = project.items.addComp(title, 1920, 1080, 1, 6, 29.97);
            layer = comp.layers.addShape();
            var contents = layer.property("ADBE Root Vectors Group");
            contents.addProperty("ADBE Vector Shape - Ellipse");
            contents.addProperty("ADBE Vector Graphic - Fill");
            p = layer.property("ADBE Transform Group").property("ADBE Position");
            requireState(!layer.threeDLayer && p.isSpatial && !p.dimensionsSeparated && !p.numKeys, "Invalid Position");
            var xs = [238.5, 1310.5, 1640.5], size = p.value.length;
            requireState(size === 2 || size === 3, "Unexpected Position size");
            for (var n = 0; n < 3; n++) {
                var point = [xs[n], 211.5];
                if (size === 3) point.push(0);
                p.setValueAtTime(n * 60 * comp.frameDuration, point);
            }
            var zero = p.keyOutSpatialTangent(1).length === 3 ? [0,0,0] : [0,0];
            for (var i = 1; i <= 3; i++) {
                p.setInterpolationTypeAtKey(i, linear, linear);
                p.setSpatialAutoBezierAtKey(i, false);
                p.setSpatialContinuousAtKey(i, false);
                p.setSpatialTangentsAtKey(i, zero, zero);
            }
            comp.openInViewer();
            layer.selected = true;
            p.selected = true;
            for (i = 1; i <= 3; i++) p.setSelectedAtKey(i, i < 3);
        } finally { app.endUndoGroup(); }
        before = snapshot();
        for (i = 0; i < 3; i++) {
            var key = before[i];
            requireState(key.selected === (i < 2) && !key.roving && !key.auto && !key.linked &&
                key.incoming[0] === "LINEAR" && key.outgoing[0] === "LINEAR", "Check initial K" + (i + 1));
            requireState(key.value[0] === xs[i] && key.value[1] === 211.5 &&
                (key.value.length === 2 || (key.value.length === 3 && key.value[2] === 0)), "Check Position K" + (i + 1));
            if (i > 0) compare(key.inPath, zero, "Initial incoming tangent");
            if (i < 2) compare(key.outPath, zero, "Initial outgoing tangent");
        }
        report("READY AE " + app.version + " | K1+K2 of 3 | " + before[0].value.length + " components");
        checkApply.onClick = function () {
            try {
                verify(true);
                report("APPLY PASS | K1 out + K2 in BEZIER 0/45 | exterior, K3, flags, selection, time, values and path unchanged");
                checkApply.enabled = false;
                checkUndo.enabled = true;
            } catch (e) { report("APPLY FAIL | " + String(e)); }
        };
        checkUndo.onClick = function () {
            try {
                verify(false);
                report("UNDO PASS | all three keys match the initial snapshot");
                checkUndo.enabled = false;
            } catch (e) { report("UNDO FAIL | " + String(e)); }
        };
        win.show();
    } catch (e) { alert(title + " | " + String(e) + " | line " + e.line); }
}());
