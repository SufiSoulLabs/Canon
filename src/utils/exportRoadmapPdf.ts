import { jsPDF } from 'jspdf';
import {
  PaceConfig,
  ProfessionRoadmap,
  RoadmapStats,
  formatDurationRangeLabel,
  formatPhaseNum,
} from '../types/roadmap';

/**
 * Normalize Unicode symbols that jsPDF's built-in Helvetica/Times fonts cannot encode
 * cleanly in WinAnsiEncoding so the PDF never renders garbled characters.
 */
function pdfSafe(input?: string | null): string {
  if (!input) return '';
  return String(input)
    .replace(/\u2014/g, ' -- ')
    .replace(/\u2013/g, '-')
    .replace(/\u2018|\u2019/g, "'")
    .replace(/\u201C|\u201D/g, '"')
    .replace(/\u2026/g, '...')
    .replace(/\u2022|\u00B7/g, '-')
    .replace(/\u2264/g, '<=')
    .replace(/\u2265/g, '>=')
    .replace(/\u2248/g, '~')
    .replace(/\u2192/g, '->')
    .replace(/\u2190/g, '<-')
    .replace(/\u00D7/g, 'x')
    .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function toFilenameSlug(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') || 'mastery-roadmap'
  );
}

export function exportRoadmapToPdf(
  roadmap: ProfessionRoadmap,
  stats: RoadmapStats,
  pace: PaceConfig,
  completedMap: Record<string, boolean> = {}
): string {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 48;
  const marginTop = 52;
  const marginBottom = 54;
  const contentWidth = pageWidth - marginX * 2;

  const INK: [number, number, number] = [24, 24, 27];
  const SECONDARY: [number, number, number] = [82, 82, 91];
  const MUTED: [number, number, number] = [113, 113, 122];
  const LAPIS: [number, number, number] = [30, 58, 138];
  const HAIRLINE: [number, number, number] = [228, 228, 231];
  const SURFACE: [number, number, number] = [248, 249, 250];

  let y = marginTop;

  const ensureSpace = (neededHeight: number) => {
    if (y + neededHeight > pageHeight - marginBottom) {
      doc.addPage();
      y = marginTop;
    }
  };

  const drawRule = (color: [number, number, number] = HAIRLINE, width = 0.6) => {
    doc.setDrawColor(...color);
    doc.setLineWidth(width);
    doc.line(marginX, y, pageWidth - marginX, y);
  };

  const writeWrapped = (
    text: string,
    opts: {
      x?: number;
      maxWidth?: number;
      font?: 'helvetica' | 'times' | 'courier';
      style?: 'normal' | 'bold' | 'italic';
      size?: number;
      lineHeight?: number;
      color?: [number, number, number];
      gapAfter?: number;
    } = {}
  ) => {
    const clean = pdfSafe(text);
    if (!clean) return;
    const x = opts.x ?? marginX;
    const maxWidth = opts.maxWidth ?? pageWidth - marginX - x;
    const size = opts.size ?? 9.5;
    const lineHeight = opts.lineHeight ?? size * 1.42;
    doc.setFont(opts.font ?? 'helvetica', opts.style ?? 'normal');
    doc.setFontSize(size);
    doc.setTextColor(...(opts.color ?? INK));

    const lines = doc.splitTextToSize(clean, maxWidth) as string[];
    for (const line of lines) {
      ensureSpace(lineHeight);
      doc.text(line, x, y);
      y += lineHeight;
    }
    if (opts.gapAfter) {
      y += opts.gapAfter;
    }
  };

  // --- HEADER / DOSSIER SUMMARY ---
  const metaLine = `${pdfSafe(roadmap.domain)}  |  ${roadmap.phases.length} Phases  |  ${stats.totalTopics} Topics  |  ${stats.totalProjects} Projects`;
  writeWrapped(metaLine.toUpperCase(), {
    font: 'helvetica',
    style: 'bold',
    size: 7.5,
    color: MUTED,
    gapAfter: 8,
  });

  writeWrapped(roadmap.title, {
    font: 'times',
    style: 'bold',
    size: 24,
    lineHeight: 28,
    color: INK,
    gapAfter: 6,
  });

  if (roadmap.tagline) {
    writeWrapped(roadmap.tagline, {
      font: 'helvetica',
      size: 10.5,
      lineHeight: 15,
      color: SECONDARY,
      gapAfter: 6,
    });
  }

  if (roadmap.competenceOutcome) {
    writeWrapped(`Outcome: ${roadmap.competenceOutcome}`, {
      font: 'helvetica',
      style: 'normal',
      size: 9.5,
      lineHeight: 14,
      color: INK,
      gapAfter: 12,
    });
  }

  // Quantitative summary box
  ensureSpace(58);
  const boxHeight = 48;
  doc.setFillColor(...SURFACE);
  doc.setDrawColor(...HAIRLINE);
  doc.setLineWidth(0.75);
  doc.roundedRect(marginX, y, contentWidth, boxHeight, 3, 3, 'FD');

  const effectiveDaysPerWeek = Math.min(6, Math.max(1, pace.daysPerWeek));
  const colW = contentWidth / 3;
  const cols = [
    {
      label: 'TOTAL EFFORT',
      value: `${stats.totalScaledHours.toLocaleString()} hrs`,
      sub:
        stats.jobReadyAfterPhase && stats.jobReadyHours
          ? `Job-ready (P01-P${formatPhaseNum(stats.jobReadyAfterPhase)}): ${stats.jobReadyHours.toLocaleString()} hrs`
          : `${stats.remainingHours.toLocaleString()} hrs remaining`,
    },
    {
      label: 'REALISTIC TIMELINE (1.0x-1.35x)',
      value: formatDurationRangeLabel(stats.totalMonths, stats.realisticMonths),
      sub: `${pace.hoursPerDay}h/d, ${effectiveDaysPerWeek}d/wk${
        stats.jobReadyMonths && stats.jobReadyRealisticMonths
          ? ` | Core: ${formatDurationRangeLabel(stats.jobReadyMonths, stats.jobReadyRealisticMonths)}`
          : ''
      }`,
    },
    {
      label: 'PROGRESS',
      value: `${stats.completionPercent}%`,
      sub: `${stats.completedProjects}/${stats.totalProjects} projects, ${stats.passedGates}/${stats.totalGates} gates`,
    },
  ];

  cols.forEach((col, i) => {
    const cx = marginX + i * colW + 12;
    if (i > 0) {
      doc.setDrawColor(...HAIRLINE);
      doc.line(marginX + i * colW, y + 8, marginX + i * colW, y + boxHeight - 8);
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(...MUTED);
    doc.text(col.label, cx, y + 14);

    doc.setFont('courier', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(...(i === 2 ? LAPIS : INK));
    doc.text(pdfSafe(col.value), cx, y + 29);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...SECONDARY);
    doc.text(pdfSafe(col.sub), cx, y + 40);
  });

  y += boxHeight + 18;

  // --- COMPOUNDING PROJECT SPINE (IF PRESENT) ---
  if (roadmap.projectSpine && roadmap.projectSpine.length > 0) {
    writeWrapped('COMPOUNDING PROJECT SPINE', {
      font: 'helvetica',
      style: 'bold',
      size: 8.5,
      color: LAPIS,
      gapAfter: 5,
    });
    for (const spine of roadmap.projectSpine) {
      writeWrapped(`${spine.artifactName}: ${spine.arcSummary}`, {
        font: 'helvetica',
        style: 'bold',
        size: 8.5,
        lineHeight: 12,
        color: INK,
        gapAfter: 2,
      });
      if (spine.phaseMilestones && spine.phaseMilestones.length > 0) {
        writeWrapped(spine.phaseMilestones.join('  ->  '), {
          x: marginX + 10,
          font: 'helvetica',
          size: 8,
          lineHeight: 11.5,
          color: SECONDARY,
          gapAfter: 6,
        });
      }
    }
    y += 6;
  }

  // --- CURRICULUM OVERVIEW ---
  writeWrapped('CURRICULUM SEQUENCE', {
    font: 'helvetica',
    style: 'bold',
    size: 8.5,
    color: LAPIS,
    gapAfter: 6,
  });

  for (const phase of roadmap.phases) {
    ensureSpace(16);
    const pStats = stats.phases[phase.id];
    const prereqText =
      phase.prerequisitePhaseNumbers && phase.prerequisitePhaseNumbers.length > 0
        ? `Prereq: P${phase.prerequisitePhaseNumbers.join(', P')}`
        : 'Entry point';
    const hrsLabel = `${pStats ? pStats.scaledHours : phase.baselineHours}h`;
    const rowTitle = `Phase ${formatPhaseNum(phase.index)} -- ${pdfSafe(phase.title)}`;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...INK);
    const leftText = doc.splitTextToSize(rowTitle, contentWidth - 135) as string[];
    doc.text(leftText[0], marginX, y);

    doc.setFont('courier', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text(pdfSafe(`${prereqText}  |  ${hrsLabel}`), pageWidth - marginX, y, {
      align: 'right',
    });
    y += 14;

    if (stats.jobReadyAfterPhase === phase.index && stats.jobReadyHours) {
      ensureSpace(14);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(...LAPIS);
      doc.text(
        pdfSafe(
          `--- JOB-READY CORE MILESTONE (${stats.jobReadyHours.toLocaleString()} hrs) | SENIOR MASTERY BELOW ---`
        ),
        marginX,
        y
      );
      y += 13;
    }
  }

  y += 8;
  drawRule(LAPIS, 1);
  y += 18;

  // --- DETAILED PHASES ---
  for (const phase of roadmap.phases) {
    ensureSpace(88);
    const pStats = stats.phases[phase.id];
    const weekSpan = pStats ? `Weeks ${pStats.startWeek}-${pStats.endWeek}` : '';
    const prereqText =
      phase.prerequisitePhaseNumbers && phase.prerequisitePhaseNumbers.length > 0
        ? `Prerequisites: Phase ${phase.prerequisitePhaseNumbers.map(formatPhaseNum).join(', ')}`
        : 'Entry Phase';

    // Phase eyebrow
    doc.setFont('courier', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...LAPIS);
    doc.text(
      pdfSafe(
        `PHASE ${formatPhaseNum(phase.index)}  |  ${pStats ? pStats.scaledHours : phase.baselineHours} HRS${weekSpan ? `  |  ${weekSpan}` : ''}  |  ${prereqText}`
      ),
      marginX,
      y
    );
    y += 14;

    writeWrapped(phase.title, {
      font: 'times',
      style: 'bold',
      size: 15.5,
      lineHeight: 19,
      color: INK,
      gapAfter: 2,
    });

    if (phase.subtitle) {
      writeWrapped(phase.subtitle, {
        font: 'helvetica',
        style: 'italic',
        size: 9.5,
        color: SECONDARY,
        gapAfter: 4,
      });
    }

    if (phase.objective) {
      writeWrapped(phase.objective, {
        font: 'helvetica',
        size: 9.5,
        lineHeight: 13.5,
        color: INK,
        gapAfter: 8,
      });
    }

    // Modules
    for (let mIdx = 0; mIdx < phase.modules.length; mIdx++) {
      const mod = phase.modules[mIdx];
      ensureSpace(46);

      writeWrapped(`${phase.index}.${mIdx + 1}  ${mod.title}`, {
        font: 'helvetica',
        style: 'bold',
        size: 10.5,
        lineHeight: 14,
        color: INK,
        gapAfter: 2,
      });

      if (mod.summary) {
        writeWrapped(mod.summary, {
          x: marginX + 10,
          font: 'helvetica',
          size: 8.8,
          lineHeight: 12.8,
          color: SECONDARY,
          gapAfter: mod.misconceptionTrap ? 3 : 5,
        });
      }

      if (mod.misconceptionTrap) {
        writeWrapped(`Intuition check: ${mod.misconceptionTrap}`, {
          x: marginX + 10,
          font: 'helvetica',
          style: 'italic',
          size: 8.5,
          lineHeight: 12.5,
          color: LAPIS,
          gapAfter: 5,
        });
      }

      // Topics
      for (const topic of mod.topics) {
        const done = Boolean(completedMap[topic.id]);
        const prefix = done ? '[x] ' : '[ ] ';
        const combined = topic.detail
          ? `${prefix}${topic.label}: ${topic.detail}`
          : `${prefix}${topic.label}`;
        writeWrapped(combined, {
          x: marginX + 14,
          font: 'helvetica',
          size: 8.5,
          lineHeight: 12.2,
          color: done ? MUTED : INK,
          gapAfter: 2.5,
        });
      }

      // Module resources
      if (mod.resources.length > 0) {
        y += 3;
        writeWrapped('Recommended Resources:', {
          x: marginX + 14,
          font: 'helvetica',
          style: 'bold',
          size: 8,
          color: LAPIS,
          gapAfter: 2,
        });

        for (const res of mod.resources) {
          ensureSpace(24);
          const scopePart = res.lengthNote ? ` (${res.lengthNote})` : '';
          const metaPart = `[${res.format} | ${res.estimatedHours}h${res.isFree ? ' | Free' : ''}]`;
          const headerText = `- ${res.title} -- ${res.authorOrSource}${scopePart} ${metaPart}`;
          writeWrapped(headerText, {
            x: marginX + 18,
            font: 'helvetica',
            style: 'normal',
            size: 8.3,
            lineHeight: 11.8,
            color: INK,
          });

          const safeUrl = (res.url || '').trim();
          if (
            (safeUrl.startsWith('https://') || safeUrl.startsWith('http://')) &&
            !safeUrl.toLowerCase().includes('google.com/search')
          ) {
            ensureSpace(12);
            doc.setFont('courier', 'normal');
            doc.setFontSize(7.5);
            doc.setTextColor(...LAPIS);
            const displayUrl =
              safeUrl.length > 88 ? `${safeUrl.slice(0, 85)}...` : safeUrl;
            doc.textWithLink(pdfSafe(displayUrl), marginX + 26, y, { url: safeUrl });
            y += 11;
          }
        }
      }

      y += 6;
    }

    // Applied Projects
    if (phase.projects.length > 0) {
      ensureSpace(44);
      writeWrapped('APPLIED PROJECTS', {
        font: 'helvetica',
        style: 'bold',
        size: 8.5,
        color: LAPIS,
        gapAfter: 4,
      });

      for (const proj of phase.projects) {
        const done = Boolean(completedMap[proj.id]);
        writeWrapped(`${done ? '[x] ' : '[ ] '}${proj.title}`, {
          x: marginX + 8,
          font: 'helvetica',
          style: 'bold',
          size: 9.5,
          color: INK,
          gapAfter: 2,
        });
        if (proj.brief) {
          writeWrapped(proj.brief, {
            x: marginX + 14,
            font: 'helvetica',
            size: 8.6,
            lineHeight: 12.4,
            color: SECONDARY,
            gapAfter: 3,
          });
        }
        for (const deliv of proj.deliverables) {
          writeWrapped(`- ${deliv}`, {
            x: marginX + 20,
            font: 'helvetica',
            size: 8.3,
            lineHeight: 11.8,
            color: INK,
            gapAfter: 1.5,
          });
        }
        y += 5;
      }
    }

    // Competence Gate Criteria
    if (phase.competenceGate.length > 0) {
      ensureSpace(36);
      writeWrapped('READINESS CHECK (CAPABILITY GATE)', {
        font: 'helvetica',
        style: 'bold',
        size: 8.5,
        color: LAPIS,
        gapAfter: 4,
      });

      for (const gate of phase.competenceGate) {
        const passed = Boolean(completedMap[gate.id]);
        writeWrapped(`${passed ? '[x] ' : '[ ] '}${gate.statement}`, {
          x: marginX + 8,
          font: 'helvetica',
          size: 8.5,
          lineHeight: 12.2,
          color: passed ? MUTED : INK,
          gapAfter: 2.5,
        });
      }
      y += 6;
    }

    y += 6;
    drawRule(HAIRLINE, 0.6);
    y += 16;
  }

  // --- RUNNING FOOTER WITH PAGE NUMBERS ---
  const totalPages = doc.getNumberOfPages();
  const dateLabel = new Date().toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(...HAIRLINE);
    doc.setLineWidth(0.5);
    doc.line(marginX, pageHeight - 36, pageWidth - marginX, pageHeight - 36);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED);
    doc.text(pdfSafe(`Canon  |  ${roadmap.title}  |  Exported ${dateLabel}`), marginX, pageHeight - 24);
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - marginX, pageHeight - 24, {
      align: 'right',
    });
  }

  const filename = `${toFilenameSlug(roadmap.title)}-roadmap.pdf`;
  doc.save(filename);
  return filename;
}
