// ── COLLECT STATE ────────────────────────────────────────────────────────
function collectState() {
  return {
    days: [0,1,2].map(d => ({
      drills: days[d].drills,
      nextId: days[d].nextId,
      startAmPm: days[d].startAmPm,
      startTime: document.getElementById(`stIn-${d}`).value,
      dateValue: document.getElementById(`datePicker-${d}`).value,
      dateDisplay: document.getElementById(`dateDisplay-${d}`).textContent,
      coachNotes: document.getElementById(`coachNotes-${d}`).innerText.trim(),
      overallNote: document.getElementById(`overallNote-${d}`).innerText.trim(),
      focusText: document.getElementById(`focusText-${d}`).innerText.trim(),
      pquote: document.getElementById(`pquote-${d}`).innerText.trim(),
    })),
    depthData,
    drillLibrary,
    nextLid,
  };
}

// saveState() is defined in src/main.ts (saves to Supabase).
