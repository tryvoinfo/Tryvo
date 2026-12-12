import React, { useState, useEffect, useCallback } from 'react';
import { supabase } from '../supabaseClient';

const AVAILABLE_CATEGORIES = [
  { id: 'cat_num', name: 'Numerical Ability' },
  { id: 'cat_eng', name: 'English Language' },
  { id: 'cat_reas', name: 'Reasoning Ability' },
  { id: 'cat_gk', name: 'General Awareness' }
];

const INITIAL_SUBTOPICS = [
  { id: 'sub_app', name: 'Approximation & Simplification', category: 'Numerical Ability' },
  { id: 'sub_di', name: 'Data Interpretation (DI)', category: 'Numerical Ability' },
  { id: 'sub_ser', name: 'Number Series', category: 'Numerical Ability' },
  { id: 'sub_cloze', name: 'Cloze Test', category: 'English Language' },
  { id: 'sub_err', name: 'Error Detection', category: 'English Language' },
  { id: 'sub_rc', name: 'Reading Comprehension', category: 'English Language' },
  { id: 'sub_puz', name: 'Seating Arrangement & Puzzles', category: 'Reasoning Ability' },
  { id: 'sub_syl', name: 'Syllogism', category: 'Reasoning Ability' }
];

const buildExamTree = (examId, secMap, subsList) => {
  if (!examId) return [];
  const examSections = secMap[examId] || [];

  return examSections.map((sec) => {
    const secId = sec.section_id || sec.id;
    const secName = (sec.section_name || '').trim().toLowerCase();
    const firstWord = secName.split(/\s+/)[0] || '';

    const matchedSubs = subsList.filter((sub) => {
      if (sub.section_id && String(sub.section_id) === String(secId)) return true;
      const subCat = (sub.category || '').trim().toLowerCase();
      return Boolean(firstWord && subCat.includes(firstWord));
    });

    return {
      name: sec.section_name,
      section_id: secId,
      no_of_questions: sec.no_of_questions !== undefined ? sec.no_of_questions : 20,
      subtopics: matchedSubs.map((s) => ({ id: s.id, name: s.name }))
    };
  });
};

const cleanText = (text) => {
  if (!text) return '';
  return String(text)
    .replace(/â€“/g, '–')
    .replace(/â€”/g, '—')
    .replace(/â€™/g, "'")
    .replace(/â€œ/g, '"')
    .replace(/â€ /g, '"');
};

export default function AdminCurriculumBuilder() {
  const [activeStudioTab, setActiveStudioTab] = useState('canvas'); // 'canvas' | 'manager'
  const [exams, setExams] = useState([]);
  const [selectedExamId, setSelectedExamId] = useState('');

  // Subtopic weight percentage tracking state
  const [subWeights, setSubWeights] = useState({});

  const [availableSubtopics, setAvailableSubtopics] = useState(INITIAL_SUBTOPICS);

  // 3-Tier Tree Structure
  const [examTree, setExamTree] = useState([]);
  const [sectionsMap, setSectionsMap] = useState({});
  const [loading, setLoading] = useState(false);
  const [draggedItem, setDraggedItem] = useState(null);

  // Edit Modal State for Manager Tab
  const [editingExam, setEditingExam] = useState(null);
  const [editExamName, setEditExamName] = useState('');
  const [editDuration, setEditDuration] = useState(60);
  const [editSections, setEditSections] = useState([]);

  // Auto-balancing proportional slider weight handler with explicit 100% boundary locking
  const handleWeightChange = (changedSubId, newPercentage, categorySubtopics) => {
    const targetVal = Math.max(0, Math.min(100, Number(newPercentage)));
    const updatedWeights = { ...subWeights, [changedSubId]: targetVal };

    const otherSubIds = categorySubtopics.map((s) => s.id).filter((sId) => sId !== changedSubId);

    if (targetVal === 100) {
      otherSubIds.forEach((sId) => {
        updatedWeights[sId] = 0;
      });
    } else if (otherSubIds.length > 0) {
      const remainingPool = 100 - targetVal;
      const defaultShare = remainingPool / otherSubIds.length;
      const currentOtherSum = otherSubIds.reduce(
        (sum, sId) => sum + (subWeights[sId] !== undefined ? subWeights[sId] : defaultShare),
        0
      );

      otherSubIds.forEach((sId) => {
        const oldVal = subWeights[sId] !== undefined ? subWeights[sId] : defaultShare;
        if (currentOtherSum > 0) {
          updatedWeights[sId] = Number(((oldVal / currentOtherSum) * remainingPool).toFixed(1));
        } else {
          updatedWeights[sId] = Number(defaultShare.toFixed(1));
        }
      });

      const totalSum = targetVal + otherSubIds.reduce((sum, sId) => sum + updatedWeights[sId], 0);
      if (totalSum !== 100) {
        const diff = Number((100 - totalSum).toFixed(1));
        updatedWeights[otherSubIds[0]] = Math.max(0, Number((updatedWeights[otherSubIds[0]] + diff).toFixed(1)));
      }
    }

    setSubWeights(updatedWeights);
  };

  const loadBlueprintData = useCallback(async (currentExamId) => {
    try {
      const [{ data: examsData, error: exErr }, { data: sectionsData, error: secErr }, { data: subtopicsData, error: subErr }] =
        await Promise.all([
          supabase.from('exams').select('*'),
          supabase.from('exam_sections').select('*'),
          supabase.from('subtopics').select('*')
        ]);

      if (exErr) console.error('Error loading exams:', exErr);
      if (secErr) console.error('Error loading sections:', secErr);
      if (subErr) console.error('Error loading subtopics:', subErr);

      let resolvedExamId = currentExamId;
      if (examsData && examsData.length > 0) {
        setExams(examsData);
        const currentExists = examsData.some((e) => String(e.exam_id || e.id) === String(currentExamId));
        if (!currentExamId || !currentExists) {
          resolvedExamId = examsData[0].exam_id || examsData[0].id;
          setSelectedExamId(resolvedExamId);
        }
      } else {
        const defaultExam = { exam_id: 'E0001', exam_name: 'SBI Clerical Prelims', duration_minutes: 60 };
        setExams([defaultExam]);
        if (!currentExamId) {
          resolvedExamId = 'E0001';
          setSelectedExamId('E0001');
        }
      }

      const map = {};
      (sectionsData || []).forEach((sec) => {
        const eId = sec.exam_id;
        if (!eId) return;
        if (!map[eId]) map[eId] = [];
        map[eId].push(sec);
      });
      setSectionsMap(map);

      let nextSubs = INITIAL_SUBTOPICS;
      if (subtopicsData && subtopicsData.length > 0) {
        nextSubs = subtopicsData.map((s) => ({
          id: s.subtopic_id || s.id,
          name: s.subtopic_name || s.name,
          category: s.category || 'Numerical Ability',
          section_id: s.section_id || null
        }));
        setAvailableSubtopics(nextSubs);
      }

      setExamTree(buildExamTree(resolvedExamId, map, nextSubs));
    } catch (err) {
      console.error('Error loading blueprints:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchBlueprintData = async () => {
    setLoading(true);
    await loadBlueprintData(selectedExamId);
  };

  useEffect(() => {
    let active = true;
    (async () => {
      if (active) {
        await loadBlueprintData('');
      }
    })();
    return () => {
      active = false;
    };
  }, [loadBlueprintData]);

  // Drag & Drop Handlers
  const handleDragStart = (e, item, type) => {
    setDraggedItem({ item, type });
  };

  const handleDropOnCanvas = (e) => {
    e.preventDefault();
    if (!draggedItem || draggedItem.type !== 'category') return;

    const category = draggedItem.item;
    if (!examTree.some((c) => c.name.toLowerCase() === category.name.toLowerCase())) {
      setExamTree((prev) => [...prev, { name: category.name, no_of_questions: 20, subtopics: [] }]);
    }
    setDraggedItem(null);
  };

  const handleDropOnCategory = (e, categoryName) => {
    e.preventDefault();
    if (!draggedItem || draggedItem.type !== 'subtopic') return;

    const subtopic = draggedItem.item;
    setExamTree((prev) =>
      prev.map((c) => {
        if (c.name.toLowerCase() !== categoryName.toLowerCase()) return c;
        if (c.subtopics.some((s) => s.id === subtopic.id)) return c;
        return {
          ...c,
          subtopics: [...c.subtopics, { id: subtopic.id, name: subtopic.name }]
        };
      })
    );
    setDraggedItem(null);
  };

  const allowDrop = (e) => e.preventDefault();

  const removeItem = (catIndex, subIndex = null) => {
    setExamTree((prev) => {
      if (subIndex !== null) {
        return prev.map((c, idx) =>
          idx === catIndex ? { ...c, subtopics: c.subtopics.filter((_, sIdx) => sIdx !== subIndex) } : c
        );
      }
      return prev.filter((_, idx) => idx !== catIndex);
    });
  };

  // Save 3-tier hierarchy to Supabase using dynamic question counts
const handleSaveBlueprint = async () => {
    if (!selectedExamId) return;
    setLoading(true);
    try {
      const existingSections = sectionsMap[selectedExamId] || [];
      const existingIds = existingSections.map((s) => s.section_id || s.id).filter(Boolean);

      const keptSectionIds = [];

      for (const cat of examTree) {
        const secId = cat.section_id || `${selectedExamId}_${Math.random().toString(36).substring(2, 7)}`;
        const qCount = Number(cat.no_of_questions) || 20;
        keptSectionIds.push(secId);

        const { error: secErr } = await supabase.from('exam_sections').upsert([
          {
            section_id: secId,
            exam_id: selectedExamId,
            section_name: cat.name,
            no_of_questions: qCount,
            maximum_marks: qCount,
            duration_minutes: 20,
            section_duration_minutes: 20
          }
        ], { onConflict: 'section_id' });
        if (secErr) throw secErr;

        if (cat.subtopics && cat.subtopics.length > 0) {
          const subIds = cat.subtopics.map((s) => s.id);
          const { error: subUpdateErr } = await supabase
            .from('subtopics')
            .update({ section_id: secId, category: cat.name })
            .in('subtopic_id', subIds);
          if (subUpdateErr) throw subUpdateErr;
        }
      }

      // Only remove sections that were explicitly deleted from the canvas
      const removedSectionIds = existingIds.filter((id) => !keptSectionIds.includes(id));
      if (removedSectionIds.length > 0) {
        // Safely unlink subtopics before deleting removed sections
        await supabase
          .from('subtopics')
          .update({ section_id: null })
          .in('section_id', removedSectionIds);

        const { error: delErr } = await supabase
          .from('exam_sections')
          .delete()
          .in('section_id', removedSectionIds);
        if (delErr) throw delErr;
      }

      alert('3-tier exam blueprint and organogram successfully synchronized!');
      await fetchBlueprintData();
    } catch (err) {
      console.error(err);
      alert('Error saving structure: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenEdit = (exam) => {
    setEditingExam(exam);
    setEditExamName(exam.exam_name || exam.name || '');
    setEditDuration(exam.duration_minutes || 60);
    const examSecs = sectionsMap[exam.exam_id || exam.id] || [];
    setEditSections(JSON.parse(JSON.stringify(examSecs)));
  };

 const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingExam) return;

    const examId = editingExam.exam_id || editingExam.id;
    setLoading(true);

    try {
      const { error: examErr } = await supabase
        .from('exams')
        .update({
          exam_name: editExamName,
          duration_minutes: Number(editDuration)
        })
        .eq('exam_id', examId);
      if (examErr) throw examErr;

      const existingSections = sectionsMap[examId] || [];
      const existingIds = existingSections.map((s) => s.section_id || s.id).filter(Boolean);

      const sectionsToUpsert = editSections.map((sec) => ({
        exam_id: examId,
        section_id: sec.section_id || `SEC_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        section_name: sec.section_name,
        no_of_questions: Number(sec.no_of_questions) || 20,
        maximum_marks: Number(sec.no_of_questions) || 20,
        duration_minutes: Number(sec.duration_minutes || sec.section_duration_minutes || 20),
        section_duration_minutes: Number(sec.duration_minutes || sec.section_duration_minutes || 20)
      }));

      const keptIds = sectionsToUpsert.map((s) => s.section_id);

      if (sectionsToUpsert.length > 0) {
        const { error: upsertErr } = await supabase
          .from('exam_sections')
          .upsert(sectionsToUpsert, { onConflict: 'section_id' });
        if (upsertErr) throw upsertErr;
      }

      const removedIds = existingIds.filter((id) => !keptIds.includes(id));
      if (removedIds.length > 0) {
        await supabase
          .from('subtopics')
          .update({ section_id: null })
          .in('section_id', removedIds);

        const { error: delErr } = await supabase
          .from('exam_sections')
          .delete()
          .in('section_id', removedIds);
        if (delErr) throw delErr;
      }

      alert(`Updated blueprint for "${editExamName}"!`);
      setEditingExam(null);
      await fetchBlueprintData();
    } catch (err) {
      alert('Failed to update: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteExam = async (examId) => {
    if (!window.confirm('Cancel and delete this exam blueprint?')) return;
    setLoading(true);
    try {
      const { error: delSecErr } = await supabase.from('exam_sections').delete().eq('exam_id', examId);
      if (delSecErr) throw delSecErr;
      const { error: delExErr } = await supabase.from('exams').delete().eq('exam_id', examId);
      if (delExErr) throw delExErr;
      alert('Exam blueprint deleted.');
      await fetchBlueprintData();
    } catch (err) {
      alert('Delete failed: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const selectedExamObj = exams.find((ex) => String(ex.exam_id || ex.id) === String(selectedExamId));

  return (
    <div className="flex-1 bg-[oklch(0.16_0.03_265)] text-[oklch(0.96_0.012_265)] p-6 sm:p-10 font-sans flex flex-col gap-8 overflow-y-auto">
      {/* Top Header & Tab Switcher */}
      <div className="flex flex-wrap justify-between items-center bg-[oklch(0.23_0.045_265)] border border-white/10 p-6 rounded-3xl shadow-xl gap-4">
        <div>
          <span className="font-mono text-xs text-[oklch(0.94_0.21_118)] uppercase tracking-widest font-bold">3-Tier Organogram Studio</span>
          <h1 className="text-2xl font-black font-['Archivo_Black'] tracking-tight">Exams ➔ Categories ➔ Subtopics Builder</h1>
        </div>

        <div className="flex gap-2 font-mono text-xs">
          <button
            onClick={() => setActiveStudioTab('canvas')}
            className={`px-4 py-2 rounded-xl font-bold uppercase transition cursor-pointer ${
              activeStudioTab === 'canvas'
                ? 'bg-[oklch(0.94_0.21_118)] text-[oklch(0.16_0.03_265)] shadow-[0_0_15px_rgba(204,255,0,0.2)]'
                : 'bg-[oklch(0.16_0.03_265)] text-[oklch(0.68_0.04_265)] border border-white/5 hover:text-white'
            }`}
          >
            🎨 Visual Canvas
          </button>
          <button
            onClick={() => {
              setActiveStudioTab('manager');
              fetchBlueprintData();
            }}
            className={`px-4 py-2 rounded-xl font-bold uppercase transition cursor-pointer ${
              activeStudioTab === 'manager'
                ? 'bg-[oklch(0.94_0.21_118)] text-[oklch(0.16_0.03_265)] shadow-[0_0_15px_rgba(204,255,0,0.2)]'
                : 'bg-[oklch(0.16_0.03_265)] text-[oklch(0.68_0.04_265)] border border-white/5 hover:text-white'
            }`}
          >
            📋 Manage Blueprints ({exams.length})
          </button>
        </div>
      </div>

      {/* TAB 1: VISUAL CANVAS BUILDER */}
      {activeStudioTab === 'canvas' && (
        <>
          {/* Target Exam Dropdown Bar */}
          <div className="flex flex-wrap justify-between items-center bg-[oklch(0.23_0.045_265)] border border-white/10 p-6 rounded-3xl shadow-xl gap-4">
            <div className="font-mono text-xs text-[oklch(0.68_0.04_265)] uppercase tracking-wider flex items-center gap-2">
              <span>Tier 1 Target Exam:</span>
              <select
                className="bg-[oklch(0.16_0.03_265)] border border-white/10 rounded-xl px-4 py-2 text-white font-bold focus:outline-none focus:border-[oklch(0.94_0.21_118)] cursor-pointer"
                value={selectedExamId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setSelectedExamId(nextId);
                  setExamTree(buildExamTree(nextId, sectionsMap, availableSubtopics));
                }}
              >
                {exams.map((ex) => (
                  <option key={ex.exam_id || ex.id} value={ex.exam_id || ex.id}>
                    {cleanText(ex.exam_name || ex.name)}
                  </option>
                ))}
              </select>
            </div>

            <button
              onClick={handleSaveBlueprint}
              disabled={loading}
              className="px-6 py-2.5 bg-[oklch(0.94_0.21_118)] text-[oklch(0.16_0.03_265)] font-mono font-extrabold uppercase tracking-widest rounded-xl hover:brightness-110 transition cursor-pointer"
            >
              {loading ? 'Saving...' : '💾 Save Blueprint Hierarchy'}
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start font-mono text-xs">
            {/* Left Palette: Drag Source Elements */}
            <div className="lg:col-span-4 bg-[oklch(0.23_0.045_265)] border border-white/10 rounded-3xl p-6 space-y-6 shadow-xl">
              <h3 className="font-bold text-[oklch(0.94_0.21_118)] uppercase tracking-widest border-b border-white/10 pb-3">
                📦 Available Elements (Drag)
              </h3>

              <div className="space-y-4">
                <div>
                  <span className="text-[oklch(0.68_0.04_265)] uppercase tracking-wider block mb-2 font-bold">Tier 2: Categories / Subjects</span>
                  <div className="flex flex-wrap gap-2">
                    {AVAILABLE_CATEGORIES.map((cat) => (
                      <div
                        key={cat.id}
                        draggable
                        onDragStart={(e) => handleDragStart(e, cat, 'category')}
                        className="px-3.5 py-2 rounded-xl bg-[oklch(0.16_0.03_265)] border border-white/15 text-[oklch(0.96_0.012_265)] font-bold cursor-grab active:cursor-grabbing hover:border-[oklch(0.94_0.21_118)] transition shadow"
                      >
                        📂 {cat.name}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-2">
                  <span className="text-[oklch(0.68_0.04_265)] uppercase tracking-wider block mb-2 font-bold">Tier 3: Subtopics</span>
                  <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                    {availableSubtopics.map((sub) => (
                      <div
                        key={sub.id}
                        draggable
                        onDragStart={(e) => handleDragStart(e, sub, 'subtopic')}
                        className="p-3 rounded-xl bg-[oklch(0.16_0.03_265)] border border-white/10 text-[oklch(0.96_0.012_265)] cursor-grab active:cursor-grabbing hover:border-[oklch(0.94_0.21_118)] transition flex justify-between items-center"
                      >
                        <span>📄 {sub.name}</span>
                        <span className="text-[9px] text-[oklch(0.68_0.04_265)]">({sub.category})</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Right Canvas: 3-Tier Hierarchy Tree */}
            <div
              className="lg:col-span-8 bg-[oklch(0.23_0.045_265)] border border-white/10 rounded-3xl p-8 shadow-xl min-h-[500px] flex flex-col items-center relative overflow-x-auto"
              onDragOver={allowDrop}
              onDrop={handleDropOnCanvas}
            >
              <div className="w-full flex justify-between items-center border-b border-white/10 pb-4 mb-6">
                <span className="font-bold text-[oklch(0.94_0.21_118)] uppercase tracking-widest">
                  🌳 Organogram Tree Canvas
                </span>
                <span className="text-[oklch(0.68_0.04_265)]">Drop Category here, then drop Subtopics inside</span>
              </div>

              {/* Tier 1 Root Node: Selected Exam */}
              <div className="px-8 py-3.5 rounded-2xl bg-[oklch(0.94_0.21_118)] text-[oklch(0.16_0.03_265)] uppercase tracking-widest font-black shadow-[0_0_25px_rgba(204,255,0,0.3)] text-center">
                🎓 {cleanText(selectedExamObj?.exam_name || selectedExamObj?.name || 'Selected Exam')}
              </div>

              <div className="w-0.5 h-6 bg-white/20"></div>

              {examTree.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center p-12 border-2 border-dashed border-white/10 rounded-2xl w-full text-[oklch(0.68_0.04_265)] space-y-2 mt-2">
                  <p className="uppercase tracking-widest font-bold">Canvas is Empty</p>
                  <p>Drag a Subject Category from the left palette onto this canvas.</p>
                </div>
              ) : (
                <div className="w-full grid grid-cols-1 md:grid-cols-2 gap-6 mt-2">
                  {examTree.map((cat, cIdx) => (
                    <div
                      key={cIdx}
                      onDragOver={allowDrop}
                      onDrop={(e) => handleDropOnCategory(e, cat.name)}
                      className="bg-[oklch(0.16_0.03_265)] border border-white/15 rounded-2xl p-5 space-y-4 shadow-lg relative"
                    >
                      {/* Tier 2 Header: Category & Question Count Input */}
                      <div className="flex justify-between items-center border-b border-white/10 pb-3 gap-2">
                        <span className="font-bold text-[oklch(0.94_0.21_118)] uppercase tracking-wider truncate">
                          📂 {cat.name}
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          <div className="flex items-center gap-1 font-mono text-[10px]">
                            <span className="text-[oklch(0.68_0.04_265)]">Qs:</span>
                            <input
                              type="number"
                              min="1"
                              max="200"
                              value={cat.no_of_questions !== undefined ? cat.no_of_questions : 20}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                setExamTree((prev) =>
                                  prev.map((item, idx) => (idx === cIdx ? { ...item, no_of_questions: val } : item))
                                );
                              }}
                              className="w-14 bg-[oklch(0.23_0.045_265)] border border-white/10 rounded-lg px-2 py-1 text-white font-bold text-center"
                            />
                          </div>
                          <button
                            onClick={() => removeItem(cIdx)}
                            className="text-rose-400 hover:text-rose-300 font-bold text-xs cursor-pointer"
                          >
                            ✕
                          </button>
                        </div>
                      </div>

                      {/* Tier 3 Container: Subtopics with Percentage Sliders */}
                      <div className="space-y-2.5 min-h-[70px] p-2 bg-white/5 rounded-xl border border-dashed border-white/10">
                        {cat.subtopics.length === 0 ? (
                          <div className="text-center py-4 text-[oklch(0.68_0.04_265)] text-[11px] italic">
                            Drop subtopics here
                          </div>
                        ) : (
                          cat.subtopics.map((sub, sIdx) => {
                            const sId = sub.id;
                            const defaultVal = Math.round(100 / cat.subtopics.length);
                            const currentWeight = subWeights[sId] !== undefined ? subWeights[sId] : defaultVal;

                            return (
                              <div
                                key={sId}
                                className="bg-[oklch(0.23_0.045_265)] border border-white/10 p-3 rounded-xl space-y-2"
                              >
                                <div className="flex justify-between items-center">
                                  <span className="font-bold text-[oklch(0.96_0.012_265)]">↳ 📄 {sub.name}</span>
                                  <div className="flex items-center gap-2">
                                    <span className="text-[oklch(0.94_0.21_118)] font-extrabold px-2 py-0.5 bg-[oklch(0.94_0.21_118)]/10 rounded-lg text-xs">
                                      {currentWeight}%
                                    </span>
                                    <button
                                      onClick={() => removeItem(cIdx, sIdx)}
                                      className="text-rose-400 hover:text-rose-300 text-[10px] cursor-pointer"
                                    >
                                      ✕
                                    </button>
                                  </div>
                                </div>

                                <div className="flex items-center gap-2">
                                  <input
                                    type="range"
                                    min="0"
                                    max="100"
                                    step="1"
                                    value={currentWeight}
                                    onChange={(e) => handleWeightChange(sId, e.target.value, cat.subtopics)}
                                    className="w-full accent-[oklch(0.94_0.21_118)] cursor-pointer h-1.5 bg-white/10 rounded-lg"
                                  />
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* TAB 2: EXAMS & BLUEPRINT MANAGER */}
      {activeStudioTab === 'manager' && (
        <div className="space-y-6 font-mono">
          <div className="flex justify-between items-center">
            <div>
              <h2 className="text-xl font-black font-['Archivo_Black'] tracking-tight">Existing Exam Blueprints</h2>
              <p className="text-xs text-[oklch(0.68_0.04_265)] mt-1 uppercase tracking-wider">Inspect, modify, or cancel active database exam structures</p>
            </div>
            <button
              onClick={fetchBlueprintData}
              className="px-4 py-2 bg-[oklch(0.23_0.045_265)] hover:bg-[oklch(0.23_0.045_265)]/80 text-[oklch(0.94_0.21_118)] text-xs uppercase tracking-wider font-bold rounded-xl border border-[oklch(0.94_0.21_118)]/30 transition cursor-pointer"
            >
              ↻ Refresh List
            </button>
          </div>

          {loading ? (
            <div className="text-center py-12 text-xs text-[oklch(0.68_0.04_265)] uppercase tracking-widest animate-pulse">Loading blueprints...</div>
          ) : exams.length === 0 ? (
            <div className="bg-[oklch(0.23_0.045_265)] border border-white/10 rounded-3xl p-12 text-center text-xs text-[oklch(0.68_0.04_265)]">
              No exam blueprints found.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {exams.map((exam) => {
                const eId = exam.exam_id || exam.id;
                const examSections = sectionsMap[eId] || [];

                return (
                  <div key={eId} className="bg-[oklch(0.23_0.045_265)] border border-white/10 rounded-3xl p-6 space-y-4 shadow-xl flex flex-col justify-between">
                    <div className="space-y-2">
                      <div className="flex justify-between items-start">
                        <span className="text-[10px] text-[oklch(0.94_0.21_118)] font-bold uppercase tracking-widest bg-[oklch(0.94_0.21_118)]/10 px-2.5 py-1 rounded-lg">
                          ID: {eId}
                        </span>
                        <span className="text-xs text-[oklch(0.68_0.04_265)] font-bold">
                          ⏱️ {exam.duration_minutes || 60} Mins
                        </span>
                      </div>

                      <h3 className="text-lg font-bold text-[oklch(0.96_0.012_265)] font-sans">{cleanText(exam.exam_name || exam.name)}</h3>
                    </div>

                    <div className="space-y-2 pt-2 border-t border-white/10 text-xs">
                      <span className="text-[10px] text-[oklch(0.68_0.04_265)] uppercase tracking-wider block font-bold">
                        Attached Categories & Subtopics ({examSections.length}):
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {examSections.length === 0 ? (
                          <span className="text-rose-400 italic text-[11px]">No sections attached</span>
                        ) : (
                          examSections.map((sec, sIdx) => (
                            <span
                              key={sIdx}
                              className="bg-[oklch(0.16_0.03_265)] border border-white/5 text-[oklch(0.96_0.012_265)] px-2.5 py-1 rounded-lg text-[11px]"
                            >
                              {cleanText(sec.section_name)} ({sec.no_of_questions || 20} Qs)
                            </span>
                          ))
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 pt-2">
                      <button
                        onClick={() => handleOpenEdit(exam)}
                        className="py-2.5 bg-[oklch(0.94_0.21_118)] hover:brightness-110 text-[oklch(0.16_0.03_265)] text-xs uppercase tracking-wider font-extrabold rounded-xl transition cursor-pointer shadow"
                      >
                        ✏️ Edit Blueprint
                      </button>
                      <button
                        onClick={() => handleDeleteExam(eId)}
                        className="py-2.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30 text-xs uppercase tracking-wider font-bold rounded-xl transition cursor-pointer"
                      >
                        🗑️ Cancel Exam
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* EDIT BLUEPRINT MODAL */}
      {editingExam && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center z-50 p-4 font-mono">
          <div className="bg-[oklch(0.23_0.045_265)] border border-white/20 rounded-3xl p-6 sm:p-8 max-w-xl w-full space-y-6 shadow-2xl text-[oklch(0.96_0.012_265)] max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-white/10 pb-4">
              <div>
                <span className="text-[10px] text-[oklch(0.94_0.21_118)] uppercase tracking-widest font-bold">Blueprint Editor</span>
                <h3 className="text-lg font-bold font-sans">{cleanText(editingExam.exam_name || editingExam.name)}</h3>
              </div>
              <button onClick={() => setEditingExam(null)} className="text-slate-400 hover:text-white text-lg font-bold">
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4 text-xs">
              <div>
                <label className="block uppercase tracking-wider text-[oklch(0.68_0.04_265)] mb-1">Exam Name</label>
                <input
                  type="text"
                  required
                  value={editExamName}
                  onChange={(e) => setEditExamName(e.target.value)}
                  className="w-full bg-[oklch(0.16_0.03_265)] border border-white/10 rounded-xl p-3 text-sm text-white focus:border-[oklch(0.94_0.21_118)] focus:outline-none"
                />
              </div>

              <div>
                <label className="block uppercase tracking-wider text-[oklch(0.68_0.04_265)] mb-1">Total Duration (Minutes)</label>
                <input
                  type="number"
                  required
                  value={editDuration}
                  onChange={(e) => setEditDuration(e.target.value)}
                  className="w-full bg-[oklch(0.16_0.03_265)] border border-white/10 rounded-xl p-3 text-sm text-white focus:border-[oklch(0.94_0.21_118)] focus:outline-none"
                />
              </div>

              <div className="space-y-3 pt-2 border-t border-white/10">
                <div className="flex justify-between items-center">
                  <span className="font-bold text-[oklch(0.94_0.21_118)] uppercase tracking-wider">Attached Sections / Categories</span>
                  <button
                    type="button"
                    onClick={() => {
                      setEditSections([
                        ...editSections,
                        {
                          section_id: `SEC_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
                          section_name: '',
                          no_of_questions: 20,
                          duration_minutes: 20
                        }
                      ]);
                    }}
                    className="px-3 py-1.5 rounded-xl font-bold uppercase text-xs border bg-[oklch(0.94_0.21_118)] text-[oklch(0.16_0.03_265)] hover:brightness-110 transition cursor-pointer"
                  >
                    + Add Category
                  </button>
                </div>

                {editSections.map((sec, idx) => (
                  <div key={idx} className="bg-[oklch(0.16_0.03_265)] p-4 rounded-2xl border border-white/5 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
                      <div className="sm:col-span-6">
                        <label className="block text-[10px] text-[oklch(0.68_0.04_265)] mb-1 uppercase">Category / Section Name</label>
                        <input
                          type="text"
                          value={sec.section_name}
                          onChange={(e) => {
                            const updated = [...editSections];
                            updated[idx].section_name = e.target.value;
                            setEditSections(updated);
                          }}
                          className="w-full bg-[oklch(0.23_0.045_265)] border border-white/10 rounded-xl p-2.5 text-xs text-white"
                        />
                      </div>
                      <div className="sm:col-span-4">
                        <label className="block text-[10px] text-[oklch(0.68_0.04_265)] mb-1 uppercase">No. of Questions</label>
                        <input
                          type="number"
                          min="1"
                          value={sec.no_of_questions !== undefined ? sec.no_of_questions : 20}
                          onChange={(e) => {
                            const updated = [...editSections];
                            updated[idx].no_of_questions = Number(e.target.value);
                            setEditSections(updated);
                          }}
                          className="w-full bg-[oklch(0.23_0.045_265)] border border-white/10 rounded-xl p-2.5 text-xs text-white"
                        />
                      </div>
                      <div className="sm:col-span-2 text-right pt-4">
                        {editSections.length > 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              const updated = editSections.filter((_, i) => i !== idx);
                              setEditSections(updated);
                            }}
                            className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 hover:bg-rose-500/20 transition cursor-pointer"
                            title="Remove Category"
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setEditingExam(null)}
                  className="flex-1 py-3 bg-[oklch(0.16_0.03_265)] text-[oklch(0.68_0.04_265)] uppercase font-bold tracking-widest rounded-xl border border-white/10 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 py-3 bg-[oklch(0.94_0.21_118)] text-[oklch(0.16_0.03_265)] uppercase font-extrabold tracking-widest rounded-xl shadow cursor-pointer hover:brightness-110"
                >
                  {loading ? 'Saving...' : 'Save Changes →'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
