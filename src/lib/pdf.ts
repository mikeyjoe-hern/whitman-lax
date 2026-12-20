// Day PDF (letter size): header, notes, drill schedule (or the game on game days), depth chart.
import { jsPDF } from 'jspdf'
import type { DayPlan, PlanState } from '../types'
import { drillSlots, startMinutes, to12h, totalMinutes } from './time'
import { gameResult, opponentLabel } from './week'

const BLUE: [number, number, number] = [3, 165, 227]

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

export async function downloadDayPdf(plan: PlanState, day: DayPlan) {
  const doc = new jsPDF({ unit: 'pt', format: 'letter' })
  const margin = 54
  const pageW = doc.internal.pageSize.getWidth()
  const pageH = doc.internal.pageSize.getHeight()
  const colW = pageW - margin * 2
  let y = margin

  // Logo, top right
  const logo = await loadImage(`${import.meta.env.BASE_URL}assets/logo.png`)
  if (logo) {
    try {
      doc.addImage(logo, 'PNG', pageW - margin - 60, margin - 8, 60, 40)
    } catch {
      /* logo is decorative */
    }
  }

  // Header
  doc.setFont('helvetica', 'bold').setFontSize(16).setTextColor(0)
  const isGame = day.kind === 'game'
  doc.text(`Walt Whitman LAX — ${isGame ? 'Game Day' : 'Practice Plan'}`, margin, y)
  y += 22
  doc.setFont('helvetica', 'normal').setFontSize(11).setTextColor(100)
  doc.text(day.dateDisplay, margin, y)
  y += 18
  doc.setTextColor(0).setDrawColor(...BLUE).setLineWidth(1.5)
  doc.line(margin, y, pageW - margin, y)
  y += 20

  if (isGame) {
    const g = day.game
    doc.setFont('helvetica', 'bold').setFontSize(20).setTextColor(0)
    doc.text(opponentLabel(g), margin, y)
    y += 18
    const where = [g.homeAway === 'home' ? 'Home' : g.homeAway === 'away' ? 'Away' : '', to12h(startMinutes(day)), g.location.trim()]
    doc.setFont('helvetica', 'normal').setFontSize(11).setTextColor(80)
    doc.text(where.filter(Boolean).join('  ·  '), margin, y)
    y += 24
    const r = gameResult(g)
    if (r) {
      doc.setFont('helvetica', 'bold').setFontSize(16).setTextColor(0)
      doc.text(`Final: ${r}  Whitman ${g.us} – ${g.them} ${g.opponent.trim() || 'Opponent'}`, margin, y)
      y += 24
    }
  }

  // Notes
  const notes: [string, string][] = [
    [isGame ? 'GAME NOTES' : 'COACH NOTES', (isGame ? day.game.notes : day.coachNotes).trim()],
    ['OVERALL NOTE', day.overallNote.trim()],
  ]
  if (notes.some(([, t]) => t)) {
    for (const [label, text] of notes) {
      if (!text) continue
      doc.setFont('helvetica', 'bold').setFontSize(7.5).setTextColor(140)
      doc.text(label, margin, y)
      y += 10
      const lines = doc.splitTextToSize(text, colW)
      doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(0)
      doc.text(lines, margin, y)
      y += lines.length * 11 + 6
    }
    y += 6
  }

  // Drill schedule (practice days)
  if (!isGame) {
    doc.setFont('helvetica', 'bold').setFontSize(13).setTextColor(0)
    doc.text('Drill Schedule', margin, y)
    y += 16
    const slots = drillSlots(day)
    const cols = { time: margin, drill: margin + 105, notes: margin + 240, mins: pageW - margin }
    doc.setFontSize(8).setFont('helvetica', 'bold').setTextColor(80)
    doc.text('TIME', cols.time, y)
    doc.text('DRILL', cols.drill, y)
    doc.text('NOTES', cols.notes, y)
    doc.text('MIN', cols.mins, y, { align: 'right' })
    y += 4
    doc.setDrawColor(180).setLineWidth(0.5)
    doc.line(margin, y, pageW - margin, y)
    y += 10

    doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(0)
    day.drills.forEach((dr, i) => {
      const s = slots[i]
      const drillLines: string[] = doc.splitTextToSize(dr.name || '', 125)
      const noteLines: string[] = doc.splitTextToSize(dr.notes || '', 155)
      const rowH = Math.max(drillLines.length, noteLines.length) * 11 + 6
      if (y + rowH > pageH - margin) {
        doc.addPage()
        y = margin
      }
      if (i % 2 === 0) {
        doc.setFillColor(248, 248, 248)
        doc.rect(margin, y - 9, colW, rowH, 'F')
      }
      doc.setTextColor(0)
      doc.text(s ? `${s.start}–${s.end}` : '—', cols.time, y)
      doc.text(drillLines, cols.drill, y)
      doc.text(noteLines, cols.notes, y)
      doc.text(String(dr.dur || ''), cols.mins, y, { align: 'right' })
      y += rowH
    })

    y += 4
    doc.setFont('helvetica', 'bold').setFontSize(9).setTextColor(0)
    doc.text(`Total: ${totalMinutes(day)} min`, pageW - margin, y, { align: 'right' })
    y += 16
  }

  // Depth chart: two columns, scaled down to fit the rest of the page when possible
  if (y + 50 > pageH - margin) {
    doc.addPage()
    y = margin
  }
  doc.setDrawColor(...BLUE).setLineWidth(1.5)
  doc.line(margin, y, pageW - margin, y)
  y += 12
  doc.setFont('helvetica', 'bold').setFontSize(13).setTextColor(0)
  doc.text('Depth Chart', margin, y)
  y += 14

  const groups = Object.entries(plan.depthData)
  const halfW = (colW - 16) / 2
  const BASE_PLAYER_H = 10
  const BASE_HEADER_H = 8
  const BASE_GAP = 14

  const sim = [0, 0]
  groups.forEach(([, g], i) => (sim[i % 2] += BASE_HEADER_H + g.players.length * BASE_PLAYER_H + BASE_GAP))
  const vScale = Math.min(1, (pageH - y - margin) / Math.max(sim[0], sim[1], 1))

  doc.setFont('helvetica', 'normal').setFontSize(9)
  let hScale = 1
  for (const [, g] of groups) {
    g.players.forEach((p, i) => {
      const w = doc.getStringUnitWidth(`${i + 1}.  ${p.name}${p.starter ? '  (S)' : ''}${p.injured ? '  (INJ)' : ''}`) * 9 * (p.starter ? 1.08 : 1)
      if (w > halfW - 16) hScale = Math.min(hScale, (halfW - 16) / w)
    })
  }
  const scale = Math.min(vScale, hScale)
  const playerH = Math.max(8, Math.round(BASE_PLAYER_H * scale))
  const headerGap = Math.max(2, Math.round(BASE_HEADER_H * scale))
  const groupGap = Math.max(12, Math.round(BASE_GAP * scale))
  const nameSize = Math.max(6.5, 9 * scale)
  const headerSize = Math.max(6, 8.5 * scale)

  const colY = [y, y]
  let col = 0
  for (const [name, g] of groups) {
    const blockH = 16 + g.players.length * playerH + groupGap
    if (colY[col] + blockH > pageH - margin) {
      doc.addPage()
      colY[0] = colY[1] = margin
      col = 0
    }
    const x = margin + col * (halfW + 16)
    let gy = colY[col]
    doc.setFont('helvetica', 'bold').setFontSize(headerSize).setTextColor(0)
    doc.text(name, x, gy)
    doc.setDrawColor(0).setLineWidth(0.5)
    doc.line(x, gy + 2, x + halfW, gy + 2)
    gy += headerGap
    g.players.forEach((p, i) => {
      gy += playerH
      // Starters in bold with (S); injured players in gray with (INJ).
      doc.setFont('helvetica', p.starter ? 'bold' : 'normal').setFontSize(nameSize).setTextColor(p.injured ? 140 : 0)
      doc.text(`${i + 1}.  ${p.name}${p.starter ? '  (S)' : ''}${p.injured ? '  (INJ)' : ''}`, x + 8, gy)
    })
    doc.setTextColor(0)
    colY[col] = gy + groupGap
    col = col === 0 ? 1 : 0
  }

  doc.save(`${isGame ? 'Game' : 'PracticePlan'}_${day.dateDisplay.replace(/,?\s+/g, '_')}.pdf`)
}
