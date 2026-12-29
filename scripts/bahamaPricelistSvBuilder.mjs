import fs from 'node:fs';
import path from 'node:path';

export const DEFAULT_EXCHANGE_RATE = 12.2;
export const ACRYLIC_SPECIAL_SURCHARGE_EUR = 200;

export const MODEL_META = {
    Pure: {
        tagline: 'instegsmodellen',
        color: '#7da598',
        tabIndex: 0
    },
    One: {
        tagline: 'den exklusiva',
        color: '#1b1d1f',
        tabIndex: 1
    },
    Jumbrella: {
        tagline: 'klassikern',
        color: '#4b4e52',
        tabIndex: 2
    },
    'Jumbrella XL': {
        tagline: 'den stora',
        color: '#34373b',
        tabIndex: 3
    },
    'Jumbrella outSide': {
        tagline: 'friarmsparasollen',
        color: '#5a524c',
        tabIndex: 4
    },
    Magnum: {
        tagline: 'jätten',
        color: '#d62027',
        tabIndex: 5
    },
    Largo: {
        tagline: 'den extraordinära',
        color: '#c81c23',
        tabIndex: 6
    }
};

export function convertEurToSek(eurAmount, rate = DEFAULT_EXCHANGE_RATE) {
    if (typeof eurAmount !== 'number' || !Number.isFinite(eurAmount)) {
        return null;
    }
    const rounded = Math.round(eurAmount * rate);
    return Object.is(rounded, -0) ? 0 : rounded;
}

export function formatSekNumber(sekAmount) {
    const absFormatted = new Intl.NumberFormat('sv-SE', {
        minimumFractionDigits: 0,
        maximumFractionDigits: 0
    })
        .format(Math.abs(sekAmount))
        .replace(/\u00A0/g, '\u00A0');
    if (sekAmount < 0) {
        return `−${absFormatted}`;
    }
    return absFormatted;
}

export function formatCellValue(rawValue, rate, options = {}) {
    const { isSurcharge = false } = options;
    if (rawValue === null || rawValue === undefined) {
        return '–';
    }
    if (rawValue === 'included') {
        return 'Ingår';
    }
    if (rawValue === 'on request') {
        return 'På förfrågan';
    }
    const sek = convertEurToSek(rawValue, rate);
    if (sek === null) {
        return '–';
    }
    if (isSurcharge) {
        if (sek === 0) {
            return '+0';
        }
        return sek > 0 ? `+${formatSekNumber(sek)}` : formatSekNumber(sek);
    }
    return formatSekNumber(sek);
}

export function normalizeSwedishSize(sizeLabel) {
    return String(sizeLabel)
        .replace(/\./g, ',')
        .replace(/x/gi, '×')
        .replace(/\s*×\s*/g, ' × ')
        .replace(/^ø\s*/i, 'ø ');
}

function escapeHtml(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function shapeIconSvg(shape) {
    if (shape === 'round') {
        return `<svg class="shape-icon" viewBox="0 0 18 18" aria-hidden="true">
            <circle cx="9" cy="9" r="7.5" fill="#d62027" />
            <g stroke="#ffffff" stroke-width="0.9">
                <line x1="9" y1="1.5" x2="9" y2="16.5" />
                <line x1="1.5" y1="9" x2="16.5" y2="9" />
                <line x1="3.7" y1="3.7" x2="14.3" y2="14.3" />
                <line x1="14.3" y1="3.7" x2="3.7" y2="14.3" />
            </g>
        </svg>`;
    }
    if (shape === 'square') {
        return `<svg class="shape-icon" viewBox="0 0 18 18" aria-hidden="true">
            <rect x="1.5" y="1.5" width="15" height="15" fill="#d62027" />
            <g stroke="#ffffff" stroke-width="0.9">
                <line x1="9" y1="1.5" x2="9" y2="16.5" />
                <line x1="1.5" y1="9" x2="16.5" y2="9" />
                <line x1="1.5" y1="1.5" x2="16.5" y2="16.5" />
                <line x1="16.5" y1="1.5" x2="1.5" y2="16.5" />
            </g>
        </svg>`;
    }
    return `<svg class="shape-icon shape-icon-rect" viewBox="0 0 24 18" aria-hidden="true">
        <rect x="1.5" y="2.5" width="21" height="13" fill="#d62027" />
        <g stroke="#ffffff" stroke-width="0.9">
            <line x1="12" y1="2.5" x2="12" y2="15.5" />
            <line x1="1.5" y1="9" x2="22.5" y2="9" />
            <line x1="1.5" y1="2.5" x2="22.5" y2="15.5" />
            <line x1="22.5" y1="2.5" x2="1.5" y2="15.5" />
        </g>
    </svg>`;
}

function modelSilhouetteSvg(modelName) {
    if (modelName === 'Jumbrella outSide') {
        return `<svg class="model-art" viewBox="0 0 170 76" aria-hidden="true">
            <polygon points="10,48 64,20 120,48" fill="#d62027" />
            <polygon points="64,20 120,48 114,52 64,33 16,52" fill="#9a171c" opacity="0.45" />
            <line x1="64" y1="20" x2="64" y2="55" stroke="#222" stroke-width="2.5" />
            <line x1="146" y1="14" x2="146" y2="74" stroke="#222" stroke-width="5.5" />
            <line x1="64" y1="20" x2="146" y2="18" stroke="#555" stroke-width="1.2" />
            <line x1="64" y1="53" x2="146" y2="30" stroke="#222" stroke-width="2.8" />
            <line x1="104" y1="44" x2="146" y2="60" stroke="#222" stroke-width="2.2" />
        </svg>`;
    }
    if (modelName === 'Largo') {
        return `<svg class="model-art" viewBox="0 0 170 76" aria-hidden="true">
            <path d="M12,24 Q85,48 85,74 Q85,48 158,24 Q85,34 12,24 Z" fill="#d62027" />
            <line x1="85" y1="10" x2="26" y2="27" stroke="#222" stroke-width="2" />
            <line x1="85" y1="10" x2="144" y2="27" stroke="#222" stroke-width="2" />
            <line x1="85" y1="10" x2="55" y2="30" stroke="#222" stroke-width="2" />
            <line x1="85" y1="10" x2="115" y2="30" stroke="#222" stroke-width="2" />
            <line x1="85" y1="10" x2="85" y2="74" stroke="#222" stroke-width="4.5" />
            <circle cx="85" cy="10" r="3" fill="#222" />
        </svg>`;
    }
    const poleWidth = modelName === 'Magnum' ? 6 : modelName === 'Jumbrella XL' ? 5 : modelName === 'One' ? 4.5 : 3.5;
    const canopySpan = modelName === 'Magnum' ? [6, 164] : modelName === 'Jumbrella XL' ? [12, 158] : [20, 150];
    return `<svg class="model-art" viewBox="0 0 170 76" aria-hidden="true">
        <polygon points="${canopySpan[0]},44 85,14 ${canopySpan[1]},44" fill="#d62027" />
        <polygon points="${canopySpan[0] + 6},47 85,30 ${canopySpan[1] - 6},47" fill="#222" opacity="0.22" />
        <line x1="85" y1="14" x2="85" y2="74" stroke="#222" stroke-width="${poleWidth}" />
        <line x1="85" y1="36" x2="${canopySpan[0] + 22}" y2="45" stroke="#222" stroke-width="1.8" />
        <line x1="85" y1="36" x2="${canopySpan[1] - 22}" y2="45" stroke="#222" stroke-width="1.8" />
        <circle cx="85" cy="13" r="3.2" fill="#222" />
    </svg>`;
}

function bahamaWordmarkSvg(className = 'bahama-logo') {
    return `<svg class="${className}" viewBox="0 0 172 42" aria-label="BaHaMa">
        <text x="0" y="33" font-family="'Trebuchet MS', 'Segoe UI', Arial, sans-serif" font-weight="900" font-size="38" letter-spacing="0.5" fill="#d62027">BaHaMa</text>
        <text x="155" y="16" font-family="'Segoe UI', Arial, sans-serif" font-weight="700" font-size="11" fill="#d62027">®</text>
    </svg>`;
}

function coverWireframeSvg() {
    return `<svg class="cover-wireframe" viewBox="0 0 700 420" aria-hidden="true">
        <g fill="none" stroke="#e4e6e9" stroke-width="1.6" stroke-linejoin="round">
            <path d="M18,122 Q118,162 118,268 L118,415 M235,122 Q135,162 135,268 L135,415" />
            <path d="M18,122 Q126,140 235,122" />
            <line x1="126" y1="44" x2="18" y2="122" />
            <line x1="126" y1="44" x2="72" y2="126" />
            <line x1="126" y1="44" x2="126" y2="128" />
            <line x1="126" y1="44" x2="180" y2="126" />
            <line x1="126" y1="44" x2="235" y2="122" />
            <circle cx="126" cy="40" r="6" />
            <rect x="96" y="330" width="60" height="85" />

            <polygon points="150,248 390,140 630,248" />
            <line x1="390" y1="140" x2="390" y2="415" />
            <line x1="390" y1="140" x2="265" y2="248" />
            <line x1="390" y1="140" x2="515" y2="248" />
            <line x1="390" y1="214" x2="265" y2="248" />
            <line x1="390" y1="214" x2="515" y2="248" />
            <circle cx="390" cy="136" r="5" />

            <polygon points="365,295 545,212 695,286" />
            <line x1="545" y1="212" x2="545" y2="415" />
            <line x1="545" y1="212" x2="455" y2="292" />
            <line x1="545" y1="212" x2="625" y2="289" />
            <circle cx="545" cy="208" r="4" />

            <polygon points="45,310 185,248 325,310" />
            <line x1="185" y1="248" x2="185" y2="415" />
            <line x1="185" y1="286" x2="115" y2="310" />
            <line x1="185" y1="286" x2="255" y2="310" />

            <polygon points="470,355 590,305 690,355" />
            <line x1="590" y1="305" x2="590" y2="415" />
        </g>
    </svg>`;
}

function chunkEntries(entries, maxPerChunk) {
    if (entries.length <= maxPerChunk) {
        return [entries];
    }
    const chunkCount = Math.ceil(entries.length / maxPerChunk);
    const chunkSize = Math.ceil(entries.length / chunkCount);
    const chunks = [];
    for (let i = 0; i < entries.length; i += chunkSize) {
        chunks.push(entries.slice(i, i + chunkSize));
    }
    return chunks;
}

function renderMatrixTable(title, shapeIcons, columns, rows, options = {}) {
    const {
        subtitle = '',
        footnote = '',
        colCountClass = ''
    } = options;

    const headerCells = columns
        .map((col) => `<th class="num-col">${escapeHtml(normalizeSwedishSize(col))}</th>`)
        .join('');

    const bodyRows = rows
        .map((row) => {
            if (row.type === 'group') {
                return `<tr class="subhead-row"><td colspan="${columns.length + 1}">${escapeHtml(row.label)}</td></tr>`;
            }
            const valueCells = row.values
                .map((cell) => {
                    if (typeof cell === 'object' && cell !== null && 'colspan' in cell) {
                        return `<td class="num-col span-cell" colspan="${cell.colspan}">${escapeHtml(cell.text)}</td>`;
                    }
                    return `<td class="num-col">${escapeHtml(cell)}</td>`;
                })
                .join('');
            return `<tr><td class="label-col">${escapeHtml(row.label)}</td>${valueCells}</tr>`;
        })
        .join('');

    const iconsHtml = shapeIcons.length > 0
        ? `<span class="title-shapes"><span class="sep">|</span>${shapeIcons.map(shapeIconSvg).join('')}<span class="sep">|</span></span>`
        : '';

    const subtitleHtml = subtitle ? `<span class="section-sub">${escapeHtml(subtitle)}</span>` : '';
    const footnoteHtml = footnote ? `<p class="table-footnote">${escapeHtml(footnote)}</p>` : '';

    return `<section class="block matrix-block ${colCountClass}">
        <div class="section-heading">
            <h3 class="section-title">${escapeHtml(title)}${iconsHtml}${subtitleHtml}</h3>
            <span class="unit-badge">SEK exkl. moms</span>
        </div>
        <table class="price-table matrix-table">
            <thead>
                <tr>
                    <th class="label-col">Produkt</th>
                    ${headerCells}
                </tr>
            </thead>
            <tbody>
                ${bodyRows}
            </tbody>
        </table>
        ${footnoteHtml}
    </section>`;
}

function renderKeyValueTable(title, items, options = {}) {
    const { footnote = '' } = options;
    const bodyRows = items
        .map((item) => {
            if (item.type === 'group') {
                return `<tr class="subhead-row"><td colspan="2">${escapeHtml(item.label)}</td></tr>`;
            }
            const priceClass = item.muted ? 'price-col muted-val' : 'price-col';
            return `<tr><td class="label-col">${escapeHtml(item.label)}</td><td class="${priceClass}">${escapeHtml(item.value)}</td></tr>`;
        })
        .join('');

    const footnoteHtml = footnote ? `<p class="table-footnote">${escapeHtml(footnote)}</p>` : '';

    return `<section class="block kv-block">
        <div class="section-heading">
            <h3 class="section-title">${escapeHtml(title)}</h3>
        </div>
        <table class="price-table kv-table">
            <thead>
                <tr>
                    <th class="label-col">Produkt</th>
                    <th class="price-col">Pris i SEK exkl. moms</th>
                </tr>
            </thead>
            <tbody>
                ${bodyRows}
            </tbody>
        </table>
        ${footnoteHtml}
    </section>`;
}

function acrylicFootnoteText(rate) {
    const surchargeSek = formatSekNumber(convertEurToSek(ACRYLIC_SPECIAL_SURCHARGE_EUR, rate));
    return `*Acrylic specialfärger – minsta beställning 3 dukar, tillägg ${surchargeSek} kr per duk.`;
}

function kvItem(label, rawValue, rate) {
    const text = formatCellValue(rawValue, rate);
    return {
        label,
        value: text,
        muted: rawValue === 'on request' || rawValue === 'included'
    };
}

function buildParasolMatrixBlocks(modelName, sectionTitle, shape, sizeObj, rate, rowDefs, maxCols = 6, footnote = '') {
    const entries = Object.entries(sizeObj);
    const chunks = chunkEntries(entries, maxCols);
    return chunks.map((chunk, idx) => {
        const cols = chunk.map(([size]) => size);
        const rows = rowDefs.map((def) => {
            if (def.type === 'group') {
                return def;
            }
            return {
                label: def.label,
                values: chunk.map(([, data]) => formatCellValue(data[def.key], rate, { isSurcharge: def.isSurcharge === true }))
            };
        });
        const partLabel = chunks.length > 1 ? `(${idx + 1}/${chunks.length})` : '';
        return renderMatrixTable(
            `${modelName} | ${sectionTitle}`,
            [shape],
            cols,
            rows,
            {
                subtitle: partLabel,
                footnote: idx === chunks.length - 1 ? footnote : ''
            }
        );
    });
}

function buildGutterAndSideWallBlocks(modelName, data, rate, maxCols = 5) {
    const lengths = Object.keys(data.fabricConnectingGutter.betex05 || data.fabricConnectingGutter.pvc);
    const lengthChunks = chunkEntries(lengths, maxCols);
    const isMagnum = modelName === 'Magnum';
    const prepLabel = modelName === 'Jumbrella'
        ? 'Förberedelse för hängränna i textil'
        : 'Förinstallation för hängränna';
    const prepVal = data.preparationForFabricConnectingGutter ?? data.preInstallation;

    return lengthChunks.map((chunk, idx) => {
        const rows = [];

        if (prepVal !== undefined) {
            rows.push({
                label: prepLabel,
                values: [{ colspan: chunk.length, text: formatCellValue(prepVal, rate) }]
            });
        }

        const addGroup = (groupTitle, groupObj, fabrics) => {
            if (!groupObj) return;
            rows.push({ type: 'group', label: groupTitle });
            fabrics.forEach(([key, label]) => {
                if (!(key in groupObj)) return;
                const val = groupObj[key];
                if (typeof val === 'number') {
                    rows.push({
                        label,
                        values: [{ colspan: chunk.length, text: formatCellValue(val, rate) }]
                    });
                } else {
                    rows.push({
                        label,
                        values: chunk.map((len) => formatCellValue(val[len], rate))
                    });
                }
            });
        };

        addGroup('Hängränna i textil', data.fabricConnectingGutter, [
            ['betex05', '“betex®05”'],
            ['pvc', '“PVC”']
        ]);

        if (data.sidePanel) {
            addGroup('Sidovägg', data.sidePanel, [
                ['betex05', '“betex®05”'],
                ['acrylic', '“Acrylic”'],
                ['pvc', '“PVC”']
            ]);
        }
        if (data.sideWallWithoutWindow) {
            addGroup('Sidovägg UTAN fönster', data.sideWallWithoutWindow, [
                ['betex05', '“betex®05”'],
                ['acrylic', '“Acrylic”'],
                ['pvc', '“PVC”']
            ]);
        }
        if (data.sideWallWithoutWindowWithDoor) {
            addGroup('Sidovägg UTAN fönster, MED dörr', data.sideWallWithoutWindowWithDoor, [
                ['betex05', '“betex®05”'],
                ['acrylic', '“Acrylic”'],
                ['pvc', '“PVC”']
            ]);
        }
        if (data.sideWallWithDoor) {
            addGroup('Sidovägg MED dörr', data.sideWallWithDoor, [
                ['betex05', '“betex®05”'],
                ['acrylic', '“Acrylic”'],
                ['pvc', '“PVC”']
            ]);
        }
        if (data.sideWallWithWindow) {
            addGroup('Sidovägg MED fönster', data.sideWallWithWindow, [
                ['betex05', '“betex®05”'],
                ['acrylic', '“Acrylic”'],
                ['pvc', '“PVC”']
            ]);
        }
        if (data.sideWallWithWindowAndDoor) {
            addGroup('Sidovägg MED fönster & dörr', data.sideWallWithWindowAndDoor, [
                ['betex05', '“betex®05”'],
                ['acrylic', '“Acrylic”'],
                ['pvc', '“PVC”']
            ]);
        }

        if (isMagnum) {
            addGroup('Kopplingsstycke (vinklat)', data.connectingPieceAngled, [
                ['pvc', '“PVC”']
            ]);
            addGroup('Kopplingsstycke (rakt)', data.connectingPieceStraight, [
                ['pvc', '“PVC”']
            ]);
        } else if (data.connectingPiece) {
            addGroup('Kopplingsstycke', data.connectingPiece, [
                ['betex05', '“betex®05”'],
                ['acrylic', '“Acrylic”'],
                ['pvc', '“PVC”']
            ]);
        }

        const partLabel = lengthChunks.length > 1 ? `(${idx + 1}/${lengthChunks.length})` : '';
        return renderMatrixTable(
            `${modelName} | Hängränna & sidoväggar`,
            [],
            chunk,
            rows,
            { subtitle: partLabel }
        );
    });
}

function buildPureBlocks(model, rate) {
    const note = acrylicFootnoteText(rate);
    const parasolRows = [
        { label: '“betex®05”', key: 'betex05' },
        { label: '“Acrylic” tillägg *', key: 'acrylicSurcharge', isSurcharge: true },
        { type: 'group', label: 'Kappa' },
        { label: '“betex®05” tillägg kappa', key: 'valanceBetex05', isSurcharge: true },
        { label: '“Acrylic” tillägg kappa *', key: 'valanceAcrylic', isSurcharge: true }
    ];
    const canopyRows = [
        { label: '“betex®05” UTAN kappa', key: 'betex05WithoutValance' },
        { label: '“betex®05” MED kappa', key: 'betex05WithValance' },
        { label: '“Acrylic” UTAN kappa *', key: 'acrylicWithoutValance' },
        { label: '“Acrylic” MED kappa *', key: 'acrylicWithValance' }
    ];

    return [
        ...buildParasolMatrixBlocks('Pure', 'Parasoller – Rund', 'round', model.parasols.round, rate, parasolRows, 5),
        ...buildParasolMatrixBlocks('Pure', 'Parasoller – Kvadrat', 'square', model.parasols.square, rate, parasolRows, 5),
        ...buildParasolMatrixBlocks('Pure', 'Parasoller – Rektangel', 'rectangle', model.parasols.rectangle, rate, parasolRows, 5, note),
        renderKeyValueTable('Pure | Konfiguration', [
            kvItem('Stativfärg | Valfri RAL-färg (inget tillägg från 6:e parasollet i samma färg inom samma beställning)', model.configuration.frameColourRal, rate),
            kvItem('Extra V4A-skydd | Marin miljö', model.configuration.extraV4aMarine, rate),
            kvItem('Förlängning av parasollstolpe', model.configuration.parasolPoleExtension, rate),
            kvItem('Förkortning av parasollstolpe', model.configuration.parasolPoleShortening, rate)
        ]),
        ...buildParasolMatrixBlocks('Pure', 'Ersättningsdukar – Rund', 'round', model.replacementCanopies.round, rate, canopyRows, 5),
        ...buildParasolMatrixBlocks('Pure', 'Ersättningsdukar – Kvadrat', 'square', model.replacementCanopies.square, rate, canopyRows, 5),
        ...buildParasolMatrixBlocks('Pure', 'Ersättningsdukar – Rektangel', 'rectangle', model.replacementCanopies.rectangle, rate, canopyRows, 5, note),
        renderKeyValueTable('Pure | Flyttbar markförankring', [
            kvItem('Stålkassettram för 8 plattor | exkl. betongplattor', model.movableGroundMounting.steelCassetteFrame8Slabs, rate),
            kvItem('Stålkassettram för 8 plattor | exkl. betongplattor (pulverlackerad)', model.movableGroundMounting.steelCassetteFrame8SlabsPowderCoated, rate),
            kvItem('BaHaMa “Base” skyddskåpa för stålkassettram', model.movableGroundMounting.bahamaBaseCoverForSteelCassetteFrame, rate),
            kvItem('1 × standard betongplatta', model.movableGroundMounting.standardPavingSlab1x, rate),
            kvItem('Fyrpunktsnivellering för stålkassettram', model.movableGroundMounting.fourPointLevellingForSteelCassetteFrame, rate),
            kvItem('Stålplattfot med 4 stålplattor | enkellager', model.movableGroundMounting.steelPlateBase4PlatesSingleLayer, rate),
            kvItem('Stålplattfot med 8 stålplattor | dubbellager', model.movableGroundMounting.steelPlateBase8PlatesDoubleLayer, rate),
            kvItem('Stålplattfot med 4 stålplattor | enkellager (pulverlackerad)', model.movableGroundMounting.steelPlateBase4PlatesSingleLayerPowderCoated, rate),
            kvItem('Stålplattfot med 8 stålplattor | dubbellager (pulverlackerad)', model.movableGroundMounting.steelPlateBase8PlatesDoubleLayerPowderCoated, rate),
            kvItem('Liro flyttbar fot | inkl. adapter', model.movableGroundMounting.liroMovableBaseInclAdaptor, rate),
            kvItem('Delschen flyttbar betongfot | inkl. adapter', model.movableGroundMounting.delschenMovableConcreteBaseInclAdaptor, rate),
            kvItem('Distans för stålplattor', model.movableGroundMounting.spacerForSteelPlates, rate)
        ]),
        renderKeyValueTable('Pure | Fast markförankring', [
            kvItem('Tipphylsa för ingjutning', model.fixedGroundMounting.tiltingGroundFixing, rate),
            kvItem('Distansrör', model.fixedGroundMounting.spacer, rate),
            kvItem('Markplatta för bultning', model.fixedGroundMounting.mountingBasePlate, rate),
            kvItem('“fischer” expanderbult | 1 sats = 4 st.', model.fixedGroundMounting.fischerHeavyDutyAnchor4Pcs, rate),
            kvItem('Kombinationsfäste', model.fixedGroundMounting.combinationMounting, rate),
            kvItem('Adapterplatta för “Krinner” markskruv', model.fixedGroundMounting.adapterPlateForKrinner, rate),
            kvItem('Multiflänsskiva | exkl. överdel', model.fixedGroundMounting.multiFlangePlateExclUpperSection, rate),
            kvItem('Tippbar överdel', model.fixedGroundMounting.tiltableUpperSection, rate)
        ]),
        renderKeyValueTable('Pure | Skyddsöverdrag', [
            kvItem('Skyddsöverdrag Basic', model.protectiveCover.protectiveCoverBasic, rate),
            kvItem('Skyddsöverdrag Comfort', model.protectiveCover.protectiveCoverComfort, rate),
            kvItem('Teleskopstång', model.protectiveCover.telescopicPole, rate)
        ]),
        renderKeyValueTable('Pure | Påkörningsskydd', [
            kvItem('Påkörningsskydd', model.impactProtection.impactProtection, rate)
        ]),
        renderKeyValueTable('Pure | Tryck', [
            kvItem('Tryck på duk/kappa', model.printing.printing, rate)
        ])
    ];
}

function buildOneBlocks(model, rate) {
    const combinedEntries = [
        ...Object.entries(model.parasols.round),
        ...Object.entries(model.parasols.square)
    ];
    const cols = combinedEntries.map(([size]) => size);
    const parasolRow = [
        {
            label: '“elegance”',
            values: combinedEntries.map(([, d]) => formatCellValue(d.elegance, rate))
        }
    ];

    return [
        renderMatrixTable('One | Parasoller', ['round', 'square'], cols, parasolRow),
        renderKeyValueTable('One | Konfiguration', [
            kvItem('Stativfärg | Valfri RAL-färg (inget tillägg från 6:e parasollet i samma färg inom samma beställning)', model.configuration.frameColourRal, rate),
            kvItem('Extra V4A-skydd | Marin miljö', model.configuration.extraV4aMarine, rate),
            kvItem('Förlängning av parasollstolpe', model.configuration.parasolPoleExtension, rate),
            kvItem('Förkortning av parasollstolpe', model.configuration.parasolPoleShortening, rate)
        ]),
        renderKeyValueTable('One | Flyttbar markförankring', [
            kvItem('Stålplattfot med 8 stålplattor | 2 lager | 490 × 490 mm per platta', model.movableGroundMounting.steelPlateBase8Plates2Layers490x490, rate),
            kvItem('Stålplattfot med 4 stålplattor | 1 lager | 740 × 740 mm per platta', model.movableGroundMounting.steelPlateBase4Plates1Layer740x740, rate)
        ]),
        renderKeyValueTable('One | Fast markförankring', [
            kvItem('Tipphylsa för ingjutning', model.fixedGroundMounting.tiltingGroundFixing, rate),
            kvItem('Tipphylsa för ingjutning | Elanslutning', model.fixedGroundMounting.tiltableGroundMountingElectricalConnection, rate),
            kvItem('Åttakantig markplatta med försänkta hål', model.fixedGroundMounting.octagonalMountingBasePlateCountersunkHoles, rate),
            kvItem('“fischer” expanderbult | 1 sats = 8 st.', model.fixedGroundMounting.fischerHeavyDutyAnchor8Pcs, rate),
            kvItem('Adapterplatta för “Krinner” markskruv', model.fixedGroundMounting.adapterPlateForKrinner, rate),
            kvItem('Multiflänsskiva för 3 eller 4 parasoller', model.fixedGroundMounting.multiFlangePlateFor3Or4Parasols, rate)
        ]),
        renderKeyValueTable('One | Skyddsöverdrag', [
            kvItem('Skyddsöverdrag Comfort', model.protectiveCover.protectiveCoverComfort, rate),
            kvItem('Teleskopstång', model.protectiveCover.telescopicPole, rate)
        ]),
        renderKeyValueTable('One | Belysning', [
            kvItem('8 RGBW LED-lister (Comfort)', model.lighting.rgbwLedStrips8Comfort, rate),
            kvItem('8 RGBW LED-lister (Professional)', model.lighting.rgbwLedStrips8Professional, rate),
            kvItem('LED-spotlight', model.lighting.ledSpotlight, rate)
        ])
    ];
}

function buildJumbrellaBlocks(model, rate) {
    const note = acrylicFootnoteText(rate);
    const parasolRows = [
        { label: '“betex®05”', key: 'betex05' },
        { label: '“Acrylic” tillägg *', key: 'acrylicSurcharge', isSurcharge: true },
        { label: '“PVC” tillägg', key: 'pvcSurcharge', isSurcharge: true },
        { label: '“elegance” tillägg', key: 'eleganceSurcharge', isSurcharge: true },
        { type: 'group', label: 'Kappa' },
        { label: '“betex®05” tillägg kappa', key: 'valanceBetex05', isSurcharge: true },
        { label: '“Acrylic” tillägg kappa *', key: 'valanceAcrylic', isSurcharge: true },
        { label: '“PVC” tillägg kappa', key: 'valancePvc', isSurcharge: true }
    ];
    const canopyRows = [
        { label: '“betex®05” UTAN kappa', key: 'betex05WithoutValance' },
        { label: '“betex®05” MED kappa', key: 'betex05WithValance' },
        { label: '“Acrylic” UTAN kappa *', key: 'acrylicWithoutValance' },
        { label: '“Acrylic” MED kappa *', key: 'acrylicWithValance' },
        { label: '“PVC” UTAN kappa', key: 'pvcWithoutValance' },
        { label: '“PVC” MED kappa', key: 'pvcWithValance' },
        { label: '“elegance” UTAN kappa', key: 'eleganceWithoutValance' },
        { label: '“elegance” MED kappa', key: 'eleganceWithValance' }
    ];

    return [
        ...buildParasolMatrixBlocks('Jumbrella', 'Parasoller – Rund', 'round', model.parasols.round, rate, parasolRows, 8),
        ...buildParasolMatrixBlocks('Jumbrella', 'Parasoller – Kvadrat', 'square', model.parasols.square, rate, parasolRows, 6),
        ...buildParasolMatrixBlocks('Jumbrella', 'Parasoller – Rektangel', 'rectangle', model.parasols.rectangle, rate, parasolRows, 5, note),
        renderKeyValueTable('Jumbrella | Konfiguration', [
            kvItem('Stativfinish | Golden Oak, betong- eller Cortenståleffekt', model.configuration.frameFinishFancy, rate),
            kvItem('Stativfärg | Valfri RAL-färg (inget tillägg från 6:e parasollet i samma färg inom samma beställning)', model.configuration.frameColourRal, rate),
            kvItem('Extra V4A-skydd | Marin miljö', model.configuration.extraV4aMarine, rate),
            kvItem('Förlängning av parasollstolpe', model.configuration.parasolPoleExtension, rate),
            kvItem('Förkortning av parasollstolpe', model.configuration.parasolPoleShortening, rate)
        ]),
        ...buildParasolMatrixBlocks('Jumbrella', 'Ersättningsdukar – Rund', 'round', model.replacementCanopies.round, rate, canopyRows, 8),
        ...buildParasolMatrixBlocks('Jumbrella', 'Ersättningsdukar – Kvadrat', 'square', model.replacementCanopies.square, rate, canopyRows, 6),
        ...buildParasolMatrixBlocks('Jumbrella', 'Ersättningsdukar – Rektangel', 'rectangle', model.replacementCanopies.rectangle, rate, canopyRows, 5, note),
        ...buildGutterAndSideWallBlocks('Jumbrella', model.fabricConnectingGutterAndSideWall, rate, 5),
        renderKeyValueTable('Jumbrella | Flyttbar markförankring', [
            kvItem('Betongfot', model.movableGroundMounting.concreteBase, rate),
            kvItem('Stålkassettram för 8 plattor | exkl. betongplattor', model.movableGroundMounting.steelCassetteFrame8Slabs, rate),
            kvItem('Stålkassettram för 12 plattor | exkl. betongplattor', model.movableGroundMounting.steelCassetteFrame12Slabs, rate),
            kvItem('Stålkassettram för 8 plattor | exkl. betongplattor (pulverlackerad)', model.movableGroundMounting.steelCassetteFrame8SlabsPowderCoated, rate),
            kvItem('Stålkassettram för 12 plattor | exkl. betongplattor (pulverlackerad)', model.movableGroundMounting.steelCassetteFrame12SlabsPowderCoated, rate),
            kvItem('Stålkassettram för 16 plattor | exkl. betongplattor (pulverlackerad)', model.movableGroundMounting.steelCassetteFrame16SlabsPowderCoated, rate),
            kvItem('BaHaMa “Base” skyddskåpa för stålkassettram', model.movableGroundMounting.bahamaBaseCoverForSteelCassetteFrame, rate),
            kvItem('BaHaMa “Base” skyddskåpa för stålkassettram (stor)', model.movableGroundMounting.bahamaBaseCoverForSteelCassetteFrameLarge, rate),
            kvItem('1 × standard betongplatta', model.movableGroundMounting.standardPavingSlab1x, rate),
            kvItem('Fyrpunktsnivellering för stålkassettram', model.movableGroundMounting.fourPointLevellingForSteelCassetteFrame, rate),
            kvItem('Stålplattfot med 4 stålplattor | enkellager | 490 × 490 mm per platta', model.movableGroundMounting.steelPlateBase4Plates490x490, rate),
            kvItem('Stålplattfot med 8 stålplattor | dubbellager | 490 × 490 mm per platta', model.movableGroundMounting.steelPlateBase8Plates490x490, rate),
            kvItem('Stålplattfot med 4 stålplattor | 1 lager | 740 × 740 mm per platta', model.movableGroundMounting.steelPlateBase4Plates740x740, rate),
            kvItem('Stålplattfot med 8 stålplattor | dubbellager | 740 × 740 mm per platta', model.movableGroundMounting.steelPlateBase8Plates740x740, rate),
            kvItem('Stålplattfot med 4 stålplattor | enkellager | 490 × 490 mm per platta (pulverlackerad)', model.movableGroundMounting.steelPlateBase4Plates490x490PowderCoated, rate),
            kvItem('Stålplattfot med 8 stålplattor | dubbellager | 490 × 490 mm per platta (pulverlackerad)', model.movableGroundMounting.steelPlateBase8Plates490x490PowderCoated, rate),
            kvItem('Stålplattfot med 4 stålplattor | enkellager | 740 × 740 mm per platta (pulverlackerad)', model.movableGroundMounting.steelPlateBase4Plates740x740PowderCoated, rate),
            kvItem('Stålplattfot med 8 stålplattor | dubbellager | 740 × 740 mm per platta (pulverlackerad)', model.movableGroundMounting.steelPlateBase8Plates740x740PowderCoated, rate),
            kvItem('Liro flyttbar fot | inkl. adapter', model.movableGroundMounting.liroMovableBaseInclAdaptor, rate),
            kvItem('Delschen flyttbar betongfot | inkl. adapter', model.movableGroundMounting.delschenMovableConcreteBaseInclAdaptor, rate),
            kvItem('Distans', model.movableGroundMounting.spacer, rate),
            kvItem('Distans för elanslutning', model.movableGroundMounting.electricalSpacer, rate)
        ]),
        renderKeyValueTable('Jumbrella | Fast markförankring', [
            kvItem('Gjuthylsa', model.fixedGroundMounting.groundSocket, rate),
            kvItem('Överdel – gjuthylsa', model.fixedGroundMounting.upperSectionGroundSocket, rate),
            kvItem('Tipphylsa för ingjutning', model.fixedGroundMounting.tiltingGroundFixing, rate),
            kvItem('Tipphylsa för ingjutning | Elanslutning', model.fixedGroundMounting.tiltableGroundMountingElectricalConnection, rate),
            kvItem('Överdel – tipphylsa', model.fixedGroundMounting.upperSectionTiltableGroundMounting, rate),
            kvItem('Distans för tipphylsa', model.fixedGroundMounting.spacerForTiltableGroundSocket, rate),
            kvItem('Åttakantig markplatta med försänkta hål', model.fixedGroundMounting.octagonalMountingBasePlateCountersunkHoles, rate),
            kvItem('“fischer” expanderbult | 1 sats = 8 st.', model.fixedGroundMounting.fischerHeavyDutyAnchors8Pcs, rate),
            kvItem('Kombinationsfäste (med tippbar överdel)', model.fixedGroundMounting.combinedMountingWithTiltableUpperSection, rate),
            kvItem('Kombinationsfäste (med fast överdel)', model.fixedGroundMounting.combinedMountingWithNonTiltableUpperSection, rate),
            kvItem('Adapterplatta för “Krinner” markskruv', model.fixedGroundMounting.adapterPlateForKrinner, rate),
            kvItem('Multiflänsskiva', model.fixedGroundMounting.multiFlangePlate, rate)
        ]),
        renderKeyValueTable('Jumbrella | Skyddsöverdrag', [
            kvItem('Skyddsöverdrag Basic', model.protectiveCover.protectiveCoverBasic, rate),
            kvItem('Skyddsöverdrag Comfort', model.protectiveCover.protectiveCoverComfort, rate),
            kvItem('Teleskopstång', model.protectiveCover.telescopicPole, rate)
        ]),
        renderKeyValueTable('Jumbrella | Påkörningsskydd', [
            kvItem('Påkörningsskydd', model.impactProtection.impactProtection, rate)
        ]),
        renderKeyValueTable('Jumbrella | Belysning', [
            kvItem('Belysning | På stolpen', model.lighting.lightingOnThePole, rate),
            { type: 'group', label: 'LED-belysning' },
            kvItem('2 RGBW LED-lister (Comfort)', model.lighting.rgbwLedStrips2Comfort, rate),
            kvItem('4 RGBW LED-lister (Comfort)', model.lighting.rgbwLedStrips4Comfort, rate),
            kvItem('6 RGBW LED-lister (Comfort)', model.lighting.rgbwLedStrips6Comfort, rate),
            kvItem('8 RGBW LED-lister (Comfort)', model.lighting.rgbwLedStrips8Comfort, rate),
            kvItem('2 RGBW LED-lister (Professional)', model.lighting.rgbwLedStrips2Professional, rate),
            kvItem('4 RGBW LED-lister (Professional)', model.lighting.rgbwLedStrips4Professional, rate),
            kvItem('6 RGBW LED-lister (Professional)', model.lighting.rgbwLedStrips6Professional, rate),
            kvItem('8 RGBW LED-lister (Professional)', model.lighting.rgbwLedStrips8Professional, rate)
        ]),
        renderKeyValueTable('Jumbrella | Infravärmare', [
            kvItem('2 infravärmare', model.radiantHeaters.radiantHeaters2, rate),
            kvItem('4 infravärmare', model.radiantHeaters.radiantHeaters4, rate),
            kvItem('Förberedelse för infravärmare', model.radiantHeaters.radiantHeaterPreparation, rate),
            kvItem('Prisavdrag vid kombinerad utrustning | Belysning och infravärmare', model.radiantHeaters.priceReductionCombinedLightingAndHeaters, rate)
        ]),
        renderKeyValueTable('Jumbrella | Högtalare', [
            kvItem('Högtalare', model.speakers.speakers, rate)
        ]),
        renderKeyValueTable('Jumbrella | TV-förberedelse', [
            kvItem('TV-förberedelse för 1 TV', model.tvPreparation.tvPreparation1Tv, rate),
            kvItem('TV-förberedelse för 2 TV-apparater', model.tvPreparation.tvPreparation2Tvs, rate)
        ]),
        renderKeyValueTable('Jumbrella | Wi-Fi', [
            kvItem('Wi-Fi-förberedelse', model.wifi.wifiPreparation, rate)
        ]),
        renderKeyValueTable('Jumbrella | Tryck', [
            kvItem('Tryck på duk/kappa', model.printing.printing, rate)
        ])
    ];
}

function buildJumbrellaXlBlocks(model, rate) {
    const note = acrylicFootnoteText(rate);
    const combinedParasols = [
        ...Object.entries(model.parasols.square),
        ...Object.entries(model.parasols.rectangle)
    ];
    const cols = combinedParasols.map(([s]) => s);
    const parasolRows = [
        { label: '“betex®05”', values: combinedParasols.map(([, d]) => formatCellValue(d.betex05, rate)) },
        { label: '“Acrylic” tillägg *', values: combinedParasols.map(([, d]) => formatCellValue(d.acrylicSurcharge, rate, { isSurcharge: true })) },
        { label: '“PVC” tillägg', values: combinedParasols.map(([, d]) => formatCellValue(d.pvcSurcharge, rate, { isSurcharge: true })) },
        { type: 'group', label: 'Kappa' },
        { label: '“betex®05” tillägg kappa', values: combinedParasols.map(([, d]) => formatCellValue(d.valanceBetex05, rate, { isSurcharge: true })) },
        { label: '“Acrylic” tillägg kappa *', values: combinedParasols.map(([, d]) => formatCellValue(d.valanceAcrylic, rate, { isSurcharge: true })) },
        { label: '“PVC” tillägg kappa', values: combinedParasols.map(([, d]) => formatCellValue(d.valancePvc, rate, { isSurcharge: true })) }
    ];

    const combinedCanopies = [
        ...Object.entries(model.replacementCanopies.square),
        ...Object.entries(model.replacementCanopies.rectangle)
    ];
    const canopyRows = [
        { label: '“betex®05” UTAN kappa', values: combinedCanopies.map(([, d]) => formatCellValue(d.betex05WithoutValance, rate)) },
        { label: '“betex®05” MED kappa', values: combinedCanopies.map(([, d]) => formatCellValue(d.betex05WithValance, rate)) },
        { label: '“Acrylic” UTAN kappa *', values: combinedCanopies.map(([, d]) => formatCellValue(d.acrylicWithoutValance, rate)) },
        { label: '“Acrylic” MED kappa *', values: combinedCanopies.map(([, d]) => formatCellValue(d.acrylicWithValance, rate)) },
        { label: '“PVC” UTAN kappa', values: combinedCanopies.map(([, d]) => formatCellValue(d.pvcWithoutValance, rate)) },
        { label: '“PVC” MED kappa', values: combinedCanopies.map(([, d]) => formatCellValue(d.pvcWithValance, rate)) }
    ];

    return [
        renderMatrixTable('Jumbrella XL | Parasoller', ['square', 'rectangle'], cols, parasolRows, { footnote: note }),
        renderKeyValueTable('Jumbrella XL | Konfiguration', [
            kvItem('Stativfinish | Golden Oak, betong- eller Cortenståleffekt', model.configuration.frameFinishFancy, rate),
            kvItem('Stativfärg | Valfri RAL-färg (inget tillägg från 6:e parasollet i samma färg inom samma beställning)', model.configuration.frameColourRal, rate),
            kvItem('Extra V4A-skydd | Marin miljö', model.configuration.extraV4aMarine, rate),
            kvItem('Förlängning av parasollstolpe', model.configuration.parasolPoleExtension, rate),
            kvItem('Förkortning av parasollstolpe', model.configuration.parasolPoleShortening, rate)
        ]),
        renderMatrixTable('Jumbrella XL | Ersättningsdukar', ['square', 'rectangle'], cols, canopyRows, { footnote: note }),
        ...buildGutterAndSideWallBlocks('Jumbrella XL', model.fabricConnectingGutterAndSideWall, rate, 5),
        renderKeyValueTable('Jumbrella XL | Flyttbar markförankring', [
            kvItem('Stålkassettram för 16 plattor | exkl. betongplattor (pulverlackerad)', model.movableGroundMounting.steelCassetteFrame16SlabsPowderCoated, rate),
            kvItem('BaHaMa “Base” skyddskåpa för stålkassettram', model.movableGroundMounting.bahamaBaseCoverForSteelCassetteFrame, rate),
            kvItem('1 × standard betongplatta', model.movableGroundMounting.standardPavingSlab1x, rate),
            kvItem('Stålplattfot med 4 stålplattor | 1 lager | 740 × 740 mm per platta', model.movableGroundMounting.steelPlateBase4Plates740x740, rate),
            kvItem('Stålplattfot med 8 stålplattor | dubbellager | 740 × 740 mm per platta', model.movableGroundMounting.steelPlateBase8Plates740x740, rate),
            kvItem('Stålplattfot med 4 stålplattor | enkellager | 740 × 740 mm per platta (pulverlackerad)', model.movableGroundMounting.steelPlateBase4Plates740x740PowderCoated, rate),
            kvItem('Stålplattfot med 8 stålplattor | dubbellager | 740 × 740 mm per platta (pulverlackerad)', model.movableGroundMounting.steelPlateBase8Plates740x740PowderCoated, rate),
            kvItem('Distans', model.movableGroundMounting.spacer, rate),
            kvItem('Distans för elanslutning', model.movableGroundMounting.electricalSpacer, rate)
        ]),
        renderKeyValueTable('Jumbrella XL | Fast markförankring', [
            kvItem('Tipphylsa för ingjutning', model.fixedGroundMounting.tiltingGroundFixing, rate),
            kvItem('Tipphylsa för ingjutning | Elanslutning', model.fixedGroundMounting.tiltableGroundMountingElectricalConnection, rate),
            kvItem('Överdel – tipphylsa', model.fixedGroundMounting.upperSectionTiltableGroundMounting, rate),
            kvItem('Distans för tipphylsa', model.fixedGroundMounting.spacerForTiltableGroundSocket, rate),
            kvItem('Markplatta för bultning', model.fixedGroundMounting.mountingBasePlate, rate),
            kvItem('Kombinationsfäste', model.fixedGroundMounting.combinedMounting, rate),
            kvItem('“fischer” expanderbult | 1 sats = 8 st.', model.fixedGroundMounting.fischerHeavyDutyAnchors8Pcs, rate)
        ]),
        renderKeyValueTable('Jumbrella XL | Skyddsöverdrag', [
            kvItem('Skyddsöverdrag Comfort', model.protectiveCover.protectiveCoverComfort, rate),
            kvItem('Teleskopstång', model.protectiveCover.telescopicPole, rate)
        ]),
        renderKeyValueTable('Jumbrella XL | Påkörningsskydd', [
            kvItem('Påkörningsskydd', model.impactProtection.impactProtection, rate)
        ]),
        renderKeyValueTable('Jumbrella XL | Belysning', [
            kvItem('Belysning | På stolpen | 4 LED-lampor', model.lighting.lightingOnThePole4LedLamps, rate),
            kvItem('Belysning | På stolpen | 6 LED-lampor', model.lighting.lightingOnThePole6LedLamps, rate),
            { type: 'group', label: 'LED-belysning' },
            kvItem('8 RGBW LED-lister (Comfort)', model.lighting.rgbwLedStrips8Comfort, rate),
            kvItem('8 RGBW LED-lister (Professional)', model.lighting.rgbwLedStrips8Professional, rate)
        ]),
        renderKeyValueTable('Jumbrella XL | Infravärmare', [
            kvItem('4 infravärmare', model.radiantHeaters.radiantHeaters4, rate),
            kvItem('Förberedelse för infravärmare', model.radiantHeaters.radiantHeaterPreparation, rate),
            kvItem('Prisavdrag vid kombinerad utrustning | Belysning och infravärmare', model.radiantHeaters.priceReductionCombinedLightingAndHeaters, rate)
        ]),
        renderKeyValueTable('Jumbrella XL | Högtalare', [
            kvItem('Högtalare', model.speakers.speakers, rate)
        ]),
        renderKeyValueTable('Jumbrella XL | TV-förberedelse', [
            kvItem('TV-förberedelse för 1 TV', model.tvPreparation.tvPreparation1Tv, rate),
            kvItem('TV-förberedelse för 2 TV-apparater', model.tvPreparation.tvPreparation2Tvs, rate)
        ]),
        renderKeyValueTable('Jumbrella XL | Wi-Fi', [
            kvItem('Wi-Fi-förberedelse', model.wifi.wifiPreparation, rate)
        ]),
        renderKeyValueTable('Jumbrella XL | Emballage', [
            kvItem('Specialemballage anpassat för gaffeltruck', model.packaging.specialPackagingForkliftHandling, rate)
        ]),
        renderKeyValueTable('Jumbrella XL | Tryck', [
            kvItem('Tryck på duk/kappa', model.printing.printing, rate)
        ])
    ];
}

function buildJumbrellaOutsideBlocks(model, rate) {
    const note = acrylicFootnoteText(rate);
    const combinedParasols = [
        ...Object.entries(model.parasols.round),
        ...Object.entries(model.parasols.square)
    ];
    const cols = combinedParasols.map(([s]) => s);
    const parasolRows = [
        { label: '“betex®05”', values: combinedParasols.map(([, d]) => formatCellValue(d.betex05, rate)) },
        { label: '“Acrylic” tillägg *', values: combinedParasols.map(([, d]) => formatCellValue(d.acrylicSurcharge, rate, { isSurcharge: true })) },
        { label: '“PVC” tillägg', values: combinedParasols.map(([, d]) => formatCellValue(d.pvcSurcharge, rate, { isSurcharge: true })) },
        { label: '“elegance” tillägg', values: combinedParasols.map(([, d]) => formatCellValue(d.eleganceSurcharge, rate, { isSurcharge: true })) }
    ];

    const combinedCanopies = [
        ...Object.entries(model.replacementCanopies.round),
        ...Object.entries(model.replacementCanopies.square)
    ];
    const canopyRows = [
        { label: '“betex®05”', values: combinedCanopies.map(([, d]) => formatCellValue(d.betex05, rate)) },
        { label: '“Acrylic” *', values: combinedCanopies.map(([, d]) => formatCellValue(d.acrylic, rate)) },
        { label: '“PVC”', values: combinedCanopies.map(([, d]) => formatCellValue(d.pvc, rate)) },
        { label: '“elegance”', values: combinedCanopies.map(([, d]) => formatCellValue(d.elegance, rate)) }
    ];

    return [
        renderMatrixTable('Jumbrella outSide | Parasoller', ['round', 'square'], cols, parasolRows, { footnote: note }),
        renderKeyValueTable('Jumbrella outSide | Konfiguration', [
            kvItem('Stativfinish | Golden Oak, betong- eller Cortenståleffekt', model.configuration.frameFinishFancy, rate),
            kvItem('Stativfärg | Valfri RAL-färg (inget tillägg från 6:e parasollet i samma färg inom samma beställning)', model.configuration.frameColourRal, rate),
            kvItem('Extra V4A-skydd | Marin miljö', model.configuration.extraV4aMarine, rate),
            kvItem('Förlängning av parasollstolpe', model.configuration.parasolPoleExtension, rate)
        ]),
        renderMatrixTable('Jumbrella outSide | Ersättningsdukar', ['round', 'square'], cols, canopyRows, { footnote: note }),
        ...buildGutterAndSideWallBlocks('Jumbrella outSide', model.fabricConnectingGutterAndSideWall, rate, 5),
        renderKeyValueTable('Jumbrella outSide | Fast markförankring', [
            kvItem('Tipphylsa för ingjutning', model.fixedGroundMounting.tiltingGroundFixing, rate),
            kvItem('Tipphylsa för ingjutning | Elanslutning', model.fixedGroundMounting.tiltableGroundMountingElectricalConnection, rate),
            kvItem('Överdel – tipphylsa', model.fixedGroundMounting.upperSectionTiltableGroundMounting, rate),
            kvItem('Distans för tipphylsa', model.fixedGroundMounting.spacerForTiltableGroundSocket, rate),
            kvItem('Markplatta för bultning', model.fixedGroundMounting.mountingBasePlate, rate),
            kvItem('“fischer” expanderbult | 1 sats = 8 st.', model.fixedGroundMounting.fischerHeavyDutyAnchors8Pcs, rate),
            kvItem('Väggfästen / väggklämmor', model.fixedGroundMounting.wallClamps, rate),
            kvItem('Monteringssats för väggfästen utan tilläggsisolering (ETICS)', model.fixedGroundMounting.wallBracketsInstallationKitWithoutEtics, rate),
            kvItem('Monteringssats för väggfästen med tilläggsisolering (ETICS)', model.fixedGroundMounting.wallBracketsInstallationKitWithEtics, rate)
        ]),
        renderKeyValueTable('Jumbrella outSide | Skyddsöverdrag', [
            kvItem('Skyddsöverdrag Comfort', model.protectiveCover.protectiveCoverComfort, rate),
            kvItem('Teleskopstång', model.protectiveCover.telescopicPole, rate)
        ]),
        renderKeyValueTable('Jumbrella outSide | Påkörningsskydd', [
            kvItem('Påkörningsskydd', model.impactProtection.impactProtection, rate)
        ]),
        renderKeyValueTable('Jumbrella outSide | Belysning', [
            kvItem('4 RGBW LED-lister (Comfort)', model.lighting.rgbwLedStrips4Comfort, rate),
            kvItem('8 RGBW LED-lister (Comfort)', model.lighting.rgbwLedStrips8Comfort, rate),
            kvItem('4 RGBW LED-lister (Professional)', model.lighting.rgbwLedStrips4Professional, rate),
            kvItem('8 RGBW LED-lister (Professional)', model.lighting.rgbwLedStrips8Professional, rate)
        ]),
        renderKeyValueTable('Jumbrella outSide | Infravärmare', [
            kvItem('2 infravärmare', model.radiantHeater.radiantHeaters2, rate),
            kvItem('4 infravärmare', model.radiantHeater.radiantHeaters4, rate),
            kvItem('Förberedelse för infravärmare', model.radiantHeater.radiantHeaterPreparation, rate),
            kvItem('Prisavdrag vid kombinerad utrustning | Belysning och infravärmare', model.radiantHeater.priceReductionCombinedLightingAndHeaters, rate)
        ]),
        renderKeyValueTable('Jumbrella outSide | Tryck', [
            kvItem('Tryck på duk/kappa', model.printing.printing, rate)
        ])
    ];
}

function buildMagnumBlocks(model, rate) {
    const roundCols = Object.keys(model.parasols.round);
    const squareCols = Object.keys(model.parasols.square);

    return [
        renderMatrixTable('Magnum | Parasoller – Rund', ['round'], roundCols, [
            { label: '“PVC”', values: roundCols.map((k) => formatCellValue(model.parasols.round[k].pvc, rate)) }
        ]),
        renderMatrixTable('Magnum | Parasoller – Kvadrat', ['square'], squareCols, [
            { label: '“PVC”', values: squareCols.map((k) => formatCellValue(model.parasols.square[k].pvc, rate)) }
        ]),
        renderKeyValueTable('Magnum | Konfiguration', [
            kvItem('Stativfärg | Valfri RAL-färg (inget tillägg från 6:e parasollet i samma färg inom samma beställning)', model.configuration.frameColourRal, rate),
            kvItem('Extra V4A-skydd | Marin miljö', model.configuration.extraV4aMarine, rate)
        ]),
        renderMatrixTable('Magnum | Motor – Rund', ['round'], roundCols, [
            { label: 'Motor', values: roundCols.map((k) => formatCellValue(model.motor.round[k], rate)) }
        ]),
        renderMatrixTable('Magnum | Motor – Kvadrat', ['square'], squareCols, [
            { label: 'Motor', values: squareCols.map((k) => formatCellValue(model.motor.square[k], rate)) }
        ]),
        renderMatrixTable('Magnum | Ersättningsduk – Rund', ['round'], roundCols, [
            { label: '“PVC”', values: roundCols.map((k) => formatCellValue(model.replacementCanopy.round[k].pvc, rate)) }
        ]),
        renderMatrixTable('Magnum | Ersättningsduk – Kvadrat', ['square'], squareCols, [
            { label: '“PVC”', values: squareCols.map((k) => formatCellValue(model.replacementCanopy.square[k].pvc, rate)) }
        ]),
        ...buildGutterAndSideWallBlocks('Magnum', model.fabricConnectingGutterAndSideWall, rate, 5),
        renderKeyValueTable('Magnum | Fast markförankring', [
            kvItem('Fundamentsdel för ingjutning', model.fixedGroundMounting.foundationComponent, rate)
        ]),
        renderKeyValueTable('Magnum | Belysning', [
            kvItem('Belysning | På stolpen | 8 LED-lampor', model.lighting.lightingOnTheColumn8LedLamps, rate),
            { type: 'group', label: 'LED-belysning' },
            kvItem('8 RGBW LED-lister (Comfort)', model.lighting.rgbwLedStrips8Comfort, rate),
            kvItem('10 RGBW LED-lister (Comfort) (endast 12 × 12 m)', model.lighting.rgbwLedStrips10Comfort12x12Only, rate),
            kvItem('16 RGBW LED-lister (Comfort)', model.lighting.rgbwLedStrips16Comfort, rate),
            kvItem('20 RGBW LED-lister (Comfort) (endast 12 × 12 m)', model.lighting.rgbwLedStrips20Comfort12x12Only, rate),
            kvItem('8 RGBW LED-lister (Professional)', model.lighting.rgbwLedStrips8Professional, rate),
            kvItem('10 RGBW LED-lister (Professional) (endast 12 × 12 m)', model.lighting.rgbwLedStrips10Professional12x12Only, rate),
            kvItem('16 RGBW LED-lister (Professional)', model.lighting.rgbwLedStrips16Professional, rate),
            kvItem('20 RGBW LED-lister (Professional) (endast 12 × 12 m)', model.lighting.rgbwLedStrips20Professional12x12Only, rate)
        ]),
        renderKeyValueTable('Magnum | Infravärmare', [
            kvItem('8 infravärmare', model.radiantHeater.radiantHeaters8, rate),
            kvItem('Prisavdrag vid kombinerad utrustning | Belysning och infravärmare', model.radiantHeater.priceReductionCombinedLightingAndHeaters, rate)
        ]),
        renderKeyValueTable('Magnum | Högtalare', [
            kvItem('Högtalare', model.speaker.speakers, rate)
        ]),
        renderKeyValueTable('Magnum | TV-förberedelse', [
            kvItem('TV-förberedelse för 1 TV', model.tvPreparation.tvPreparation1Tv, rate),
            kvItem('TV-förberedelse för 2 TV-apparater', model.tvPreparation.tvPreparation2Tvs, rate)
        ]),
        renderKeyValueTable('Magnum | Wi-Fi', [
            kvItem('Wi-Fi-förberedelse', model.wifi.wifiPreparation, rate)
        ]),
        renderKeyValueTable('Magnum | Tryck', [
            kvItem('Tryck på duk', model.printing.printing, rate)
        ])
    ];
}

function buildLargoBlocks(model, rate) {
    const roundCols = Object.keys(model.parasols.round);
    const squareCols = Object.keys(model.parasols.square);

    return [
        renderMatrixTable('Largo | Parasoller – Rund', ['round'], roundCols, [
            { label: '“PVC”', values: roundCols.map((k) => formatCellValue(model.parasols.round[k].pvc, rate)) }
        ]),
        renderMatrixTable('Largo | Parasoller – Kvadrat', ['square'], squareCols, [
            { label: '“PVC”', values: squareCols.map((k) => formatCellValue(model.parasols.square[k].pvc, rate)) }
        ]),
        renderKeyValueTable('Largo | Konfiguration', [
            kvItem('Extra V4A-skydd | Marin miljö', model.configuration.extraV4aMarine, rate)
        ]),
        renderMatrixTable('Largo | Motor – Rund', ['round'], roundCols, [
            { label: 'Motor', values: roundCols.map((k) => formatCellValue(model.motor.round[k], rate)) }
        ]),
        renderMatrixTable('Largo | Motor – Kvadrat', ['square'], squareCols, [
            { label: 'Motor', values: squareCols.map((k) => formatCellValue(model.motor.square[k], rate)) }
        ]),
        renderKeyValueTable('Largo | Fast markförankring', [
            kvItem('Fundamentsdel för ingjutning', model.fixedGroundMounting.foundationComponent, rate)
        ]),
        renderKeyValueTable('Largo | Belysning', [
            kvItem('Belysning | På stolpen | 16 LED-lampor', model.lighting.lightingOnTheColumn16LedLamps, rate),
            kvItem('Belysning | På stolpen | 32 LED-lampor', model.lighting.lightingOnTheColumn32LedLamps, rate),
            { type: 'group', label: 'LED-belysning' },
            kvItem('16 RGBW LED-lister (Comfort)', model.lighting.rgbwLedStrips16Comfort, rate),
            kvItem('20 RGBW LED-lister (Comfort) (endast ø 12,5 m, 10 × 10 m, 12 × 12 m)', model.lighting.rgbwLedStrips20ComfortLargeOnly, rate),
            kvItem('16 RGBW LED-lister (Professional)', model.lighting.rgbwLedStrips16Professional, rate),
            kvItem('20 RGBW LED-lister (Professional) (endast ø 12,5 m, 10 × 10 m, 12 × 12 m)', model.lighting.rgbwLedStrips20ProfessionalLargeOnly, rate)
        ]),
        renderKeyValueTable('Largo | Tryck', [
            kvItem('Tryck på duk', model.printing.printing, rate)
        ])
    ];
}

function buildModelChapterHeader(modelName) {
    const meta = MODEL_META[modelName];
    return `<section class="block chapter-banner" style="--accent: ${meta.color};">
        <div class="chapter-text">
            <div class="chapter-eyebrow">BaHaMa® Parasoller · Prislista 2027</div>
            <h2 class="chapter-title">${escapeHtml(modelName)}</h2>
            <p class="chapter-tagline">– ${escapeHtml(meta.tagline)}</p>
        </div>
        <div class="chapter-art-wrap">
            ${modelSilhouetteSvg(modelName)}
        </div>
    </section>`;
}

export function loadDefaultBrixxLogoDataUri(rootDir = process.cwd()) {
    const logoPath = path.resolve(rootDir, 'assets/brixx_logotyp.png');
    if (!fs.existsSync(logoPath)) {
        return '';
    }
    const base64 = fs.readFileSync(logoPath).toString('base64');
    return `data:image/png;base64,${base64}`;
}

export function buildSwedishPriceListHtml(priceListData, options = {}) {
    const rate = Number.isFinite(Number(options.rate)) && Number(options.rate) > 0
        ? Number(options.rate)
        : DEFAULT_EXCHANGE_RATE;
    const brixxLogoDataUri = options.brixxLogoDataUri ?? loadDefaultBrixxLogoDataUri(options.rootDir);

    const modelBuilders = [
        ['Pure', buildPureBlocks],
        ['One', buildOneBlocks],
        ['Jumbrella', buildJumbrellaBlocks],
        ['Jumbrella XL', buildJumbrellaXlBlocks],
        ['Jumbrella outSide', buildJumbrellaOutsideBlocks],
        ['Magnum', buildMagnumBlocks],
        ['Largo', buildLargoBlocks]
    ];

    const tocRowsHtml = modelBuilders
        .map(([modelName]) => {
            const meta = MODEL_META[modelName];
            return `<div class="toc-row" data-toc-model="${escapeHtml(modelName)}">
                <span class="toc-dot" style="background: ${meta.color};"></span>
                <span class="toc-name">${escapeHtml(modelName)}</span>
                <span class="toc-tag">– ${escapeHtml(meta.tagline)}</span>
                <span class="toc-dots"></span>
                <span class="toc-page" data-page-for="${escapeHtml(modelName)}">–</span>
            </div>`;
        })
        .join('');

    const modelSourceHtml = modelBuilders
        .map(([modelName, builder]) => {
            const meta = MODEL_META[modelName];
            const modelData = priceListData.models[modelName];
            const blocks = [
                buildModelChapterHeader(modelName),
                ...builder(modelData, rate)
            ].join('\n');
            return `<div class="model-source" data-model="${escapeHtml(modelName)}" data-color="${meta.color}" data-tab-index="${meta.tabIndex}">
                ${blocks}
            </div>`;
        })
        .join('\n');

    const brixxImgCover = brixxLogoDataUri
        ? `<img class="brixx-logo-cover" src="${brixxLogoDataUri}" alt="BRIXX" />`
        : `<div class="brixx-text-fallback">BRIXX</div>`;
    const brixxImgBack = brixxLogoDataUri
        ? `<img class="brixx-logo-back" src="${brixxLogoDataUri}" alt="BRIXX" />`
        : `<div class="brixx-text-fallback">BRIXX</div>`;

    const allTabsMarkup = modelBuilders
        .map(([name]) => {
            const meta = MODEL_META[name];
            return `<div class="edge-tab" data-tab-model="${escapeHtml(name)}" style="top: ${22 + meta.tabIndex * 34}mm; background: ${meta.color};">
                <span>${escapeHtml(name)}</span>
            </div>`;
        })
        .join('');

    return `<!DOCTYPE html>
<html lang="sv">
<head>
<meta charset="UTF-8" />
<title>BaHaMa Parasoller – Prislista 2027 (SEK)</title>
<style>
    @page {
        size: A4 portrait;
        margin: 0;
    }

    * {
        box-sizing: border-box;
    }

    html, body {
        margin: 0;
        padding: 0;
        background: #ffffff;
        color: #1f2328;
        font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, Helvetica, Arial, sans-serif;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
        font-variant-numeric: tabular-nums;
    }

    .sheet {
        position: relative;
        width: 210mm;
        height: 297mm;
        overflow: hidden;
        background: #ffffff;
        page-break-after: always;
        break-after: page;
    }

    .sheet:last-child {
        page-break-after: auto;
        break-after: auto;
    }

    /* Cover page */
    .cover-sheet {
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        padding: 28mm 20mm 20mm 20mm;
    }

    .cover-top {
        text-align: center;
        padding-top: 14mm;
    }

    .cover-brand-row {
        display: inline-flex;
        align-items: center;
        gap: 10px;
    }

    .cover-brand-row .bahama-logo {
        height: 36px;
        width: auto;
    }

    .cover-brand-sep {
        font-size: 32px;
        font-weight: 200;
        color: #6b7280;
        margin: 0 2px;
    }

    .cover-brand-sub {
        font-size: 34px;
        font-weight: 300;
        color: #2b2f36;
        letter-spacing: 0.4px;
    }

    .cover-year {
        margin: 10px 0 0 0;
        font-size: 19px;
        font-weight: 400;
        color: #4b5563;
        letter-spacing: 0.6px;
    }

    .cover-pill {
        display: inline-block;
        margin-top: 18px;
        padding: 6px 16px;
        border-radius: 999px;
        background: #f5f6f8;
        border: 1px solid #e2e5ea;
        font-size: 11px;
        font-weight: 600;
        letter-spacing: 0.5px;
        text-transform: uppercase;
        color: #4b5563;
    }

    .cover-art {
        position: absolute;
        left: 0;
        right: 0;
        bottom: 42mm;
        pointer-events: none;
    }

    .cover-wireframe {
        width: 100%;
        height: auto;
        display: block;
    }

    .cover-footer {
        position: relative;
        z-index: 2;
        display: flex;
        align-items: flex-end;
        justify-content: space-between;
        border-top: 1.5px solid #e5e7eb;
        padding-top: 14px;
        background: rgba(255, 255, 255, 0.92);
    }

    .cover-sender-label {
        font-size: 9px;
        font-weight: 600;
        letter-spacing: 0.8px;
        text-transform: uppercase;
        color: #6b7280;
        margin-bottom: 5px;
    }

    .brixx-logo-cover {
        height: 28px;
        width: auto;
        display: block;
    }

    .cover-contact {
        text-align: right;
        font-size: 9.5px;
        line-height: 1.5;
        color: #4b5563;
    }

    .cover-contact strong {
        color: #1f2328;
    }

    /* TOC page */
    .toc-sheet {
        padding: 24mm 26mm 18mm 18mm;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
    }

    .toc-header-brand {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding-bottom: 12px;
        border-bottom: 1px solid #e5e7eb;
        margin-bottom: 20mm;
    }

    .toc-header-brand .bahama-logo {
        height: 20px;
    }

    .toc-header-right {
        font-size: 10px;
        color: #6b7280;
        font-weight: 500;
    }

    .toc-title {
        font-size: 32px;
        font-weight: 300;
        color: #1f2328;
        margin: 0 0 10mm 0;
        letter-spacing: 0.3px;
    }

    .toc-list {
        display: flex;
        flex-direction: column;
        gap: 14px;
    }

    .toc-row {
        display: flex;
        align-items: baseline;
        gap: 8px;
        font-size: 14px;
    }

    .toc-dot {
        width: 10px;
        height: 10px;
        border-radius: 3px;
        flex-shrink: 0;
        transform: translateY(-1px);
    }

    .toc-name {
        font-weight: 600;
        color: #1f2328;
    }

    .toc-tag {
        font-weight: 300;
        font-style: italic;
        color: #6b7280;
        font-size: 12.5px;
    }

    .toc-dots {
        flex: 1;
        border-bottom: 1px dotted #cbd5e1;
        margin: 0 6px;
        transform: translateY(-3px);
    }

    .toc-page {
        font-weight: 600;
        color: #1f2328;
        min-width: 24px;
        text-align: right;
    }

    .toc-info-box {
        margin-top: auto;
        padding: 16px 18px;
        background: #f8f9fa;
        border: 1px solid #e5e7eb;
        border-left: 3px solid #d62027;
        border-radius: 4px;
        font-size: 10px;
        line-height: 1.55;
        color: #374151;
    }

    .toc-info-box h4 {
        margin: 0 0 6px 0;
        font-size: 11px;
        font-weight: 700;
        color: #1f2328;
        text-transform: uppercase;
        letter-spacing: 0.4px;
    }

    .toc-legend {
        display: flex;
        flex-wrap: wrap;
        gap: 14px;
        margin-top: 10px;
        padding-top: 10px;
        border-top: 1px solid #e5e7eb;
        align-items: center;
    }

    .legend-item {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        font-size: 9.5px;
        color: #4b5563;
    }

    /* Right-edge tabs */
    .edge-tab {
        position: absolute;
        right: 0;
        width: 8.5mm;
        height: 31mm;
        border-radius: 5px 0 0 5px;
        display: flex;
        align-items: center;
        justify-content: center;
        color: #ffffff;
        font-size: 7.5px;
        font-weight: 600;
        letter-spacing: 0.3px;
        z-index: 10;
    }

    .edge-tab span {
        writing-mode: vertical-rl;
        transform: rotate(180deg);
        white-space: nowrap;
    }

    .toc-sheet .edge-tab {
        opacity: 0.92;
    }

    /* Interior content sheets */
    .content-sheet {
        padding: 10mm 18mm 10.5mm 13mm;
        display: flex;
        flex-direction: column;
    }

    .sheet-body {
        flex: 1;
        display: flex;
        flex-direction: column;
        gap: 6px;
        overflow: hidden;
    }

    .sheet-footer {
        height: 8mm;
        display: flex;
        align-items: flex-end;
        justify-content: space-between;
        border-top: 0.75px solid #e5e7eb;
        padding-top: 4px;
        font-size: 8px;
        color: #6b7280;
    }

    .sheet-footer-left strong {
        color: #1f2328;
        font-weight: 600;
    }

    /* Chapter banner */
    .chapter-banner {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 10px 14px;
        border-left: 4px solid var(--accent, #d62027);
        background: linear-gradient(90deg, #f8f9fa 0%, #ffffff 80%);
        border-top: 0.75px solid #eceef2;
        border-right: 0.75px solid #eceef2;
        border-bottom: 0.75px solid #eceef2;
        border-radius: 0 4px 4px 0;
        margin-bottom: 2px;
    }

    .chapter-eyebrow {
        font-size: 7.5px;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.7px;
        color: #6b7280;
        margin-bottom: 2px;
    }

    .chapter-title {
        margin: 0;
        font-size: 23px;
        font-weight: 300;
        color: #1f2328;
        line-height: 1.1;
    }

    .chapter-tagline {
        margin: 3px 0 0 0;
        font-size: 12px;
        font-weight: 300;
        font-style: italic;
        color: #4b5563;
    }

    .chapter-art-wrap {
        width: 112px;
        height: 50px;
        display: flex;
        align-items: center;
        justify-content: flex-end;
    }

    .model-art {
        width: 112px;
        height: 50px;
    }

    /* Tables */
    .block {
        width: 100%;
    }

    .section-heading {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        margin: 0 0 2.5px 0;
    }

    .section-title {
        margin: 0;
        font-size: 11.5px;
        font-weight: 400;
        color: #2b2f36;
        display: inline-flex;
        align-items: center;
        gap: 5px;
    }

    .section-sub {
        font-size: 9px;
        color: #6b7280;
        margin-left: 4px;
    }

    .title-shapes {
        display: inline-flex;
        align-items: center;
        gap: 3px;
        margin-left: 3px;
    }

    .title-shapes .sep {
        color: #9ca3af;
        font-weight: 300;
    }

    .shape-icon {
        width: 12px;
        height: 12px;
        vertical-align: middle;
    }

    .shape-icon-rect {
        width: 16px;
        height: 12px;
    }

    .unit-badge {
        font-size: 7.5px;
        color: #6b7280;
        font-weight: 500;
    }

    .price-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 8.2px;
        line-height: 1.28;
        border-top: 1px solid #374151;
        border-bottom: 1px solid #374151;
    }

    .price-table thead th {
        background: #a8adb5;
        color: #ffffff;
        font-weight: 600;
        padding: 3.4px 6px;
        text-align: left;
        border-bottom: 0.75px solid #6b7280;
        white-space: nowrap;
    }

    .price-table thead th.num-col,
    .price-table thead th.price-col {
        text-align: right;
    }

    .price-table tbody td {
        padding: 2.4px 6px;
        border-bottom: 0.5px solid #d1d5db;
        color: #1f2328;
        vertical-align: middle;
    }

    .price-table tbody tr:last-child td {
        border-bottom: none;
    }

    .price-table tbody tr.subhead-row td {
        background: #c8ccd2;
        color: #1f2328;
        font-weight: 600;
        font-size: 7.8px;
        padding: 2.8px 6px;
        border-bottom: 0.5px solid #9ca3af;
    }

    .matrix-table td.label-col {
        width: 34%;
    }

    .matrix-table td.num-col {
        text-align: right;
        white-space: nowrap;
    }

    .matrix-table td.span-cell {
        text-align: center;
        font-weight: 500;
    }

    .kv-table td.label-col {
        width: 78%;
    }

    .kv-table td.price-col {
        width: 22%;
        text-align: right;
        white-space: nowrap;
        font-weight: 500;
    }

    .kv-table td.muted-val {
        color: #6b7280;
        font-weight: 400;
        font-style: italic;
    }

    .table-footnote {
        margin: 3px 0 0 0;
        font-size: 7.6px;
        color: #4b5563;
        font-style: italic;
    }

    /* Back cover */
    .back-sheet {
        display: flex;
        flex-direction: column;
        justify-content: flex-end;
        align-items: center;
        padding: 24mm 20mm 22mm 20mm;
        text-align: center;
    }

    .back-version {
        position: absolute;
        top: 18mm;
        left: 14mm;
        writing-mode: vertical-rl;
        transform: rotate(180deg);
        font-size: 8px;
        color: #6b7280;
        letter-spacing: 0.4px;
    }

    .back-logos {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 20px;
        margin-bottom: 14px;
    }

    .back-logos .bahama-logo {
        height: 28px;
    }

    .back-logo-sep {
        width: 1px;
        height: 28px;
        background: #d1d5db;
    }

    .brixx-logo-back {
        height: 28px;
        width: auto;
    }

    .back-slogan {
        font-size: 10px;
        font-weight: 600;
        letter-spacing: 1px;
        color: #4b5563;
        margin: 0 0 10px 0;
        text-transform: uppercase;
    }

    .back-contact {
        font-size: 9.5px;
        line-height: 1.65;
        color: #374151;
        margin: 0 0 12px 0;
    }

    .back-contact strong {
        color: #1f2328;
    }

    .back-legal {
        font-size: 8.5px;
        color: #6b7280;
        border-top: 1px solid #e5e7eb;
        padding-top: 10px;
        width: 100%;
        max-width: 155mm;
    }

    /* Hidden staging area used during client-side pagination */
    #staging-area {
        position: fixed;
        left: -9999px;
        top: 0;
        width: 179mm;
        visibility: hidden;
    }
</style>
</head>
<body>
<div id="pages-root">
    <div class="sheet cover-sheet" data-sheet-kind="cover">
        <div class="cover-top">
            <div class="cover-brand-row">
                ${bahamaWordmarkSvg()}
                <span class="cover-brand-sep">|</span>
                <span class="cover-brand-sub">Parasoller</span>
            </div>
            <p class="cover-year">Prislista 2027</p>
            <div class="cover-pill">Sverige · Priser i SEK exkl. moms</div>
        </div>

        <div class="cover-art">
            ${coverWireframeSvg()}
        </div>

        <div class="cover-footer">
            <div>
                <div class="cover-sender-label">Svensk representant</div>
                ${brixxImgCover}
            </div>
            <div class="cover-contact">
                <strong>BRIXX EUROPE</strong> · Dockplatsen 1 · SE-211 19 Malmö<br />
                +46 (0) 708-500 000 · team@brixx.se · www.brixx.se
            </div>
        </div>
    </div>

    <div class="sheet toc-sheet" data-sheet-kind="toc">
        ${allTabsMarkup}
        <div>
            <div class="toc-header-brand">
                ${bahamaWordmarkSvg()}
                <span class="toc-header-right">Prislista 2027 · SEK exkl. moms</span>
            </div>
            <h1 class="toc-title">Innehåll</h1>
            <div class="toc-list">
                ${tocRowsHtml}
            </div>
        </div>

        <div class="toc-info-box">
            <h4>Prisinformation</h4>
            <div>Gäller fr.o.m. 01/2027 · Alla priser anges i SEK exkl. moms · Med reservation för pris- och produktändringar.</div>
            <div class="toc-legend">
                <span class="legend-item">${shapeIconSvg('round')} Rund</span>
                <span class="legend-item">${shapeIconSvg('square')} Kvadrat</span>
                <span class="legend-item">${shapeIconSvg('rectangle')} Rektangel</span>
                <span class="legend-item"><strong>–</strong> Ej tillgänglig</span>
                <span class="legend-item"><strong>Ingår</strong> Inkluderat i priset</span>
                <span class="legend-item"><strong>På förfrågan</strong> Offertpris vid förfrågan</span>
            </div>
        </div>
    </div>
</div>

<div id="staging-area">
    ${modelSourceHtml}
</div>

<template id="back-cover-template">
    <div class="sheet back-sheet" data-sheet-kind="back">
        <div class="back-version">01/2027 · Med reservation för pris- och produktändringar</div>
        <div class="back-logos">
            ${bahamaWordmarkSvg()}
            <span class="back-logo-sep"></span>
            ${brixxImgBack}
        </div>
        <p class="back-slogan">Parasoll | Värme | Vindskydd | Miljö</p>
        <p class="back-contact">
            <strong>BRIXX EUROPE</strong> | Dockplatsen 1 | SE-211 19 Malmö<br />
            Tel: +46 (0) 708-500 000 | E-post: team@brixx.se | <strong>www.brixx.se</strong>
        </p>
        <div class="back-legal">
            Gäller fr.o.m. 01/2027 · Alla priser anges i SEK exkl. moms · Med reservation för pris- och produktändringar.
        </div>
    </div>
</template>

<script>
window.__paginatePriceList = function paginatePriceList() {
    const pagesRoot = document.getElementById('pages-root');
    const staging = document.getElementById('staging-area');
    const modelSources = Array.from(staging.querySelectorAll('.model-source'));
    const tocPageMap = {};

    const createContentSheet = (modelName, color, tabIndex) => {
        const sheet = document.createElement('div');
        sheet.className = 'sheet content-sheet';
        sheet.dataset.sheetKind = 'model';
        sheet.dataset.model = modelName;

        const tab = document.createElement('div');
        tab.className = 'edge-tab';
        tab.style.top = (22 + tabIndex * 34) + 'mm';
        tab.style.background = color;
        tab.innerHTML = '<span>' + modelName + '</span>';
        sheet.appendChild(tab);

        const body = document.createElement('div');
        body.className = 'sheet-body';
        sheet.appendChild(body);

        const footer = document.createElement('div');
        footer.className = 'sheet-footer';
        footer.innerHTML = '<span class="sheet-footer-left"></span><span class="sheet-footer-right">BRIXX EUROPE · Priser i SEK exkl. moms</span>';
        sheet.appendChild(footer);

        pagesRoot.appendChild(sheet);
        return { sheet, body, footer };
    };

    const pageOverflowReports = [];

    for (const source of modelSources) {
        const modelName = source.dataset.model;
        const color = source.dataset.color;
        const tabIndex = Number(source.dataset.tabIndex || 0);
        const blocks = Array.from(source.children);

        let current = createContentSheet(modelName, color, tabIndex);
        tocPageMap[modelName] = pagesRoot.children.length;

        for (const block of blocks) {
            current.body.appendChild(block);
            const overflows = current.body.scrollHeight > current.body.clientHeight + 1;
            if (overflows && current.body.children.length > 1) {
                current.body.removeChild(block);
                current = createContentSheet(modelName, color, tabIndex);
                current.body.appendChild(block);
            }
        }
    }

    const backTemplate = document.getElementById('back-cover-template');
    pagesRoot.appendChild(backTemplate.content.cloneNode(true));
    staging.remove();

    const allSheets = Array.from(pagesRoot.querySelectorAll('.sheet'));
    allSheets.forEach((sheet, idx) => {
        const pageNumber = idx + 1;
        const footerLeft = sheet.querySelector('.sheet-footer-left');
        if (footerLeft) {
            const modelName = sheet.dataset.model || '';
            footerLeft.innerHTML = '<strong>' + pageNumber + '</strong> &nbsp;·&nbsp; BaHaMa ' + modelName + ' · Prislista 2027';
        }
        const body = sheet.querySelector('.sheet-body');
        if (body && body.scrollHeight > body.clientHeight + 1) {
            pageOverflowReports.push({
                page: pageNumber,
                model: sheet.dataset.model,
                scrollHeight: body.scrollHeight,
                clientHeight: body.clientHeight
            });
        }
    });

    Object.entries(tocPageMap).forEach(([modelName, pageNumber]) => {
        const el = document.querySelector('[data-page-for="' + CSS.escape(modelName) + '"]');
        if (el) {
            el.textContent = String(pageNumber);
        }
    });

    return {
        totalPages: allSheets.length,
        tocPageMap,
        overflows: pageOverflowReports
    };
};
</script>
</body>
</html>`;
}
