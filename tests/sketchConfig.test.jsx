import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { SketchConfig, SketchSetupPanel } from '../src/components/features/SketchConfig';
import { computeLayout } from '../src/utils/sectionCalculator';

function renderDepthSettings(depthLeft, depthRight, equalDepth) {
    const config = {
        width: 8000, depth: Math.max(depthLeft, depthRight), depthLeft, depthRight, equalDepth,
        includeBack: false, prioMode: 'symmetrical'
    };
    const { edgeSummaries } = computeLayout(config);
    return renderToStaticMarkup(
        <SketchSetupPanel config={config} onChange={vi.fn()} edgeSummaries={edgeSummaries} />
    );
}

describe('Sketch depth measurements', () => {
    it('shows the shared side adjustment once and keeps the requested depth in the input', () => {
        const html = renderDepthSettings(4000, 4000, true);
        expect(html).toMatch(/id="sketch-depth"[^>]+aria-describedby="sketch-depth-adjustment"[^>]+value="4000"/);
        expect(html.match(/4000 − 20 = 3980 mm/g)).toHaveLength(1);
        expect(html).toContain('Hörnöverlappet är 100 mm och hörnstolpen bygger 80 mm.');
    });

    it('explains each enabled side separately without deducting from a zero-depth side', () => {
        const split = renderDepthSettings(3200, 4000, false);
        expect(split).toContain('3200 − 20 = 3180 mm');
        expect(split).toContain('4000 − 20 = 3980 mm');
        const oneSide = renderDepthSettings(0, 2300, false);
        expect(oneSide).toContain('2300 − 20 = 2280 mm');
        expect(oneSide.match(/− 20/g)).toHaveLength(1);
        expect(renderDepthSettings(0, 0, true)).not.toContain('Hörnöverlappet');
    });
});

describe('SketchConfig zero-depth controls', () => {
    it('disables unavailable side controls for a straight 0 mm layout', () => {
        const html = renderToStaticMarkup(
            <SketchConfig
                config={{
                    activeMode: 'clickitup',
                    parasols: [],
                    selectedParasolId: null,
                    width: 8000,
                    depth: 0,
                    depthLeft: 0,
                    depthRight: 0,
                    equalDepth: true,
                    includeBack: false,
                    prioMode: 'symmetrical',
                    targetLength: 1500,
                    doorSegmentsByEdge: {},
                    manualSectionsByEdge: {}
                }}
                onChange={vi.fn()}
                selectedEdge={null}
                selectedSegmentIndex={null}
                onSelectEdge={vi.fn()}
                onSetManualPin={vi.fn()}
                onClearManualPins={vi.fn()}
                onConvertSegmentToDoor={vi.fn()}
                onSetDoorSegmentSize={vi.fn()}
                onResetDoorSegment={vi.fn()}
                edgeSummaries={{}}
                onDeleteParasol={vi.fn()}
                onRotateParasol={vi.fn()}
            />
        );

        expect(html).toContain('Rak 0 mm');
        expect(html).toContain('aria-pressed="true"');
        expect(html).toContain('data-control="include-back-toggle"');
        expect(html).toContain('Rak layout (0 mm djup) kan inte ha bak');
        expect(html).toContain('data-surface="sketch-setup-controls"');
        expect(html).not.toContain('Dörrplacering');
    });

    it('hides the straight-layout toggle when equal depth is disabled', () => {
        const html = renderToStaticMarkup(
            <SketchConfig
                config={{
                    activeMode: 'clickitup',
                    parasols: [],
                    selectedParasolId: null,
                    width: 8000,
                    depth: 4000,
                    depthLeft: 3200,
                    depthRight: 4000,
                    equalDepth: false,
                    includeBack: false,
                    prioMode: 'symmetrical',
                    targetLength: 1500,
                    doorSegmentsByEdge: {},
                    manualSectionsByEdge: {}
                }}
                onChange={vi.fn()}
                selectedEdge={null}
                selectedSegmentIndex={null}
                onSelectEdge={vi.fn()}
                onSetManualPin={vi.fn()}
                onClearManualPins={vi.fn()}
                onConvertSegmentToDoor={vi.fn()}
                onSetDoorSegmentSize={vi.fn()}
                onResetDoorSegment={vi.fn()}
                edgeSummaries={{}}
                onDeleteParasol={vi.fn()}
                onRotateParasol={vi.fn()}
            />
        );

        expect(html).toContain('Lika djup');
        expect(html).toContain('data-surface="sketch-measurements"');
        expect(html).toContain('data-surface="sketch-section-counts"');
        expect(html).not.toContain('Rak 0 mm');
    });

    it('shows a rotation control for selected rectangular parasols only', () => {
        const rectangularHtml = renderToStaticMarkup(
            <SketchConfig
                config={{
                    activeMode: 'parasol',
                    parasols: [{
                        id: 'p1',
                        label: '5x2,5 Rektangel',
                        widthMm: 5000,
                        depthMm: 2500,
                        rotationDeg: 90
                    }],
                    selectedParasolId: 'p1',
                    selectedParasolPresetId: 'jumbrella_5x25_rektangel',
                    width: 8000,
                    depth: 4000,
                    depthLeft: 4000,
                    depthRight: 4000,
                    equalDepth: true,
                    includeBack: false,
                    prioMode: 'symmetrical',
                    targetLength: 1500,
                    doorSegmentsByEdge: {},
                    manualSectionsByEdge: {}
                }}
                onChange={vi.fn()}
                selectedEdge={null}
                selectedSegmentIndex={null}
                onSelectEdge={vi.fn()}
                onSetManualPin={vi.fn()}
                onClearManualPins={vi.fn()}
                onConvertSegmentToDoor={vi.fn()}
                onSetDoorSegmentSize={vi.fn()}
                onResetDoorSegment={vi.fn()}
                edgeSummaries={{}}
                onDeleteParasol={vi.fn()}
                onRotateParasol={vi.fn()}
            />
        );

        const squareHtml = renderToStaticMarkup(
            <SketchConfig
                config={{
                    activeMode: 'parasol',
                    parasols: [{
                        id: 'p2',
                        label: '3x3 Kvadrat',
                        widthMm: 3000,
                        depthMm: 3000,
                        rotationDeg: 0
                    }],
                    selectedParasolId: 'p2',
                    selectedParasolPresetId: 'parasol_3x3',
                    width: 8000,
                    depth: 4000,
                    depthLeft: 4000,
                    depthRight: 4000,
                    equalDepth: true,
                    includeBack: false,
                    prioMode: 'symmetrical',
                    targetLength: 1500,
                    doorSegmentsByEdge: {},
                    manualSectionsByEdge: {}
                }}
                onChange={vi.fn()}
                selectedEdge={null}
                selectedSegmentIndex={null}
                onSelectEdge={vi.fn()}
                onSetManualPin={vi.fn()}
                onClearManualPins={vi.fn()}
                onConvertSegmentToDoor={vi.fn()}
                onSetDoorSegmentSize={vi.fn()}
                onResetDoorSegment={vi.fn()}
                edgeSummaries={{}}
                onDeleteParasol={vi.fn()}
                onRotateParasol={vi.fn()}
            />
        );

        expect(rectangularHtml).toContain('Riktning');
        expect(rectangularHtml).toContain('Standard');
        expect(rectangularHtml).toContain('Roterad 90°');
        expect(rectangularHtml).toContain('aria-pressed="true"');
        expect(squareHtml).not.toContain('Roterad 90°');
    });

    it('shows a selected-door panel when a door segment is selected', () => {
        const html = renderToStaticMarkup(
            <SketchConfig
                config={{
                    activeMode: 'clickitup',
                    parasols: [],
                    selectedParasolId: null,
                    width: 8000,
                    depth: 4000,
                    depthLeft: 4000,
                    depthRight: 4000,
                    equalDepth: true,
                    includeBack: false,
                    prioMode: 'symmetrical',
                    targetLength: 1500,
                    doorSegmentsByEdge: {
                        front: [{ index: 1, size: 1000 }]
                    },
                    manualSectionsByEdge: {}
                }}
                onChange={vi.fn()}
                selectedEdge="front"
                selectedSegmentIndex={1}
                onSelectEdge={vi.fn()}
                onSetManualPin={vi.fn()}
                onClearManualPins={vi.fn()}
                onConvertSegmentToDoor={vi.fn()}
                onSetDoorSegmentSize={vi.fn()}
                onResetDoorSegment={vi.fn()}
                edgeSummaries={{
                    front: {
                        segments: [
                            { index: 0, isDoor: false, length: 1600 },
                            { index: 1, isDoor: true, length: 1000 }
                        ]
                    }
                }}
                onDeleteParasol={vi.fn()}
                onRotateParasol={vi.fn()}
            />
        );

        expect(html).toContain('Vald dörr');
        expect(html).toContain('Återställ till sektion');
        expect(html).not.toContain('Dörrplacering');
    });

    it('shows Fiesta controls and selected Fiesta layer actions in fiesta mode', () => {
        const html = renderToStaticMarkup(
            <SketchConfig
                config={{
                    activeMode: 'fiesta',
                    parasols: [],
                    fiestaItems: [{
                        id: 'fiesta-1',
                        diameterMm: 700,
                        xMm: 1200,
                        yMm: 1400,
                        zLayer: 'above'
                    }],
                    selectedFiestaId: 'fiesta-1',
                    selectedParasolId: null,
                    width: 8000,
                    depth: 4000,
                    depthLeft: 4000,
                    depthRight: 4000,
                    equalDepth: true,
                    includeBack: false,
                    prioMode: 'symmetrical',
                    targetLength: 1500,
                    doorSegmentsByEdge: {},
                    manualSectionsByEdge: {}
                }}
                onChange={vi.fn()}
                selectedEdge={null}
                selectedSegmentIndex={null}
                onSelectEdge={vi.fn()}
                onSetManualPin={vi.fn()}
                onClearManualPins={vi.fn()}
                onConvertSegmentToDoor={vi.fn()}
                onSetDoorSegmentSize={vi.fn()}
                onResetDoorSegment={vi.fn()}
                edgeSummaries={{}}
                onDeleteParasol={vi.fn()}
                onRotateParasol={vi.fn()}
                onDeleteFiesta={vi.fn()}
            />
        );

        expect(html).toContain('Fiesta 70 cm');
        expect(html).toContain('Vald Fiesta');
        expect(html).toContain('Ta bort markerad Fiesta');
        expect(html).not.toContain('Under parasoll');
    });
});
