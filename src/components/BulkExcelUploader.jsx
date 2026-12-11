import React, { useState } from 'react';
import * as XLSX from 'xlsx';
import { supabase } from '../supabaseClient';

const parseMaybeJson = (val) => {
  if (val === undefined || val === null || String(val).trim() === '') return null;
  if (typeof val !== 'string') return val;
  const trimmed = val.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    if (trimmed.includes(',')) {
      return trimmed.split(',').map((s) => s.trim()).filter(Boolean);
    }
    return trimmed;
  }
};

const extractChartFromText = (qText, explicitType) => {
  const text = String(qText || '');
  const lower = text.toLowerCase();

  let chartType = explicitType ? String(explicitType).trim().toLowerCase() : null;
  if (!chartType) {
    if (lower.includes('venn diagram')) chartType = 'venn';
    else if (lower.includes('pie chart')) chartType = 'pie';
    else if (lower.includes('donut chart')) chartType = 'donut';
    else if (lower.includes('line chart')) chartType = 'line';
    else if (lower.includes('bar chart')) chartType = 'bar';
  }

  if (!chartType || chartType === 'venn') return null;

  const pairRegex = /([A-Za-z0-9\s/&-]{1,25}?)\s*=\s*([0-9]+(?:\.[0-9]+)?)/g;
  const categories = [];
  const data = [];
  let match;

  while ((match = pairRegex.exec(text)) !== null) {
    const label = match[1].replace(/^[^A-Za-z0-9]+/, '').trim();
    const num = Number(match[2]);
    if (label && !Number.isNaN(num)) {
      categories.push(label);
      data.push(num);
    }
  }

  if (data.length < 2) return null;

  return {
    chart_type: chartType,
    chart_categories: categories,
    chart_data: data
  };
};

export default function BulkExcelUploader() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [adminTab, setAdminTab] = useState('uploader');

  const ADMIN_PASSWORD = 'JAZAAAIRAA';

  const [totalVisits, setTotalVisits] = useState(0);
  const [townStats, setTownStats] = useState([]);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);

  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [validRows, setValidRows] = useState([]);
  const [invalidRows, setInvalidRows] = useState([]);

  const handleLogin = (e) => {
    e.preventDefault();
    if (passwordInput === ADMIN_PASSWORD) {
      setIsAuthenticated(true);
      setAuthError('');
      fetchAnalyticsData();
    } else {
      setAuthError('Incorrect password. Try again.');
    }
  };

  const fetchAnalyticsData = async () => {
    setAnalyticsLoading(true);
    const { data, error } = await supabase
      .from('visitor_analytics')
      .select('*')
      .order('visited_at', { ascending: false });

    if (!error && data) {
      setTotalVisits(data.length);
      const counts = {};
      data.forEach((visit) => {
        const town = visit.town || 'Unspecified Town';
        counts[town] = (counts[town] || 0) + 1;
      });

      const formattedStats = Object.keys(counts)
        .map((town) => ({ town, count: counts[town] }))
        .sort((a, b) => b.count - a.count);

      setTownStats(formattedStats);
    }
    setAnalyticsLoading(false);
  };

  const downloadTemplate = () => {
    const sampleData = [
      {
        subtopic_name: 'Simplification & Approximation',
        difficulty_level: 'Medium',
        question_text: 'What is the value of $45\\%$ of $800 + 30\\%$ of $600$?',
        option_1: '540',
        option_2: '520',
        option_3: '560',
        option_4: '580',
        option_5: '600',
        correct_option_number: 1,
        solution_explanation: '$360 + 180 = 540$.',
        title: '',
        chart_type: '',
        chart_categories: '',
        chart_data: '',
        table_data: '',
        passage_id: '',
        passage_title: '',
        passage_text: '',
        image_url: ''
      },
      {
        subtopic_name: 'Data Interpretation (DI)',
        difficulty_level: 'Medium',
        question_text: 'Bar Chart — Monthly Deposits (in ₹ Crores): Jan = 120, Feb = 150, Mar = 135, Apr = 180, May = 165. What is the percentage increase from Feb to Apr?',
        option_1: '15%',
        option_2: '20%',
        option_3: '25%',
        option_4: '30%',
        option_5: '18%',
        correct_option_number: 2,
        solution_explanation: 'Increase = $180 - 150 = 30$. Percentage increase = $\\frac{30}{150} \\times 100\\% = 20\\%$.',
        title: 'Monthly Deposits (₹ Crores)',
        chart_type: 'bar',
        chart_categories: '["Jan","Feb","Mar","Apr","May"]',
        chart_data: '[120,150,135,180,165]',
        table_data: '{"headers":["Month","Deposits (₹ Cr)"],"rows":[["Jan","120"],["Feb","150"],["Mar","135"],["Apr","180"],["May","165"]]}',
        passage_id: '',
        passage_title: '',
        passage_text: '',
        image_url: ''
      },
      {
        subtopic_name: 'Data Interpretation (DI)',
        difficulty_level: 'Medium',
        question_text: 'Pie Chart — Transaction Revenue Breakdown (Total = ₹400 Crores): UPI = 160, Net Banking = 100, Cards = 80, Branch = 60. What is the ratio of revenue from UPI and Cards combined to that from Net Banking and Branch combined?',
        option_1: '2:3',
        option_2: '3:2',
        option_3: '4:3',
        option_4: '5:3',
        option_5: '8:5',
        correct_option_number: 2,
        solution_explanation: 'UPI + Cards = $160 + 80 = 240$. Net Banking + Branch = $100 + 60 = 160$. Ratio = $240:160 = 3:2$.',
        title: 'Transaction Revenue Breakdown (₹400 Crores)',
        chart_type: 'pie',
        chart_categories: '["UPI","Net Banking","Cards","Branch"]',
        chart_data: '[160,100,80,60]',
        table_data: '{"headers":["Channel","Revenue (₹ Cr)"],"rows":[["UPI","160"],["Net Banking","100"],["Cards","80"],["Branch","60"]]}',
        passage_id: '',
        passage_title: '',
        passage_text: '',
        image_url: ''
      },
      {
        subtopic_name: 'Reasoning Ability',
        difficulty_level: 'Medium',
        question_text: 'In a survey of $200$ students, $120$ like Coffee, $90$ like Tea, and $|A \\cap B| = 40$. From the Venn diagram, how many students like neither Coffee nor Tea?',
        option_1: '30',
        option_2: '50',
        option_3: '20',
        option_4: '40',
        option_5: '80',
        correct_option_number: 1,
        solution_explanation: '$|A \\cup B| = 80 + 40 + 50 = 170$. Neither $= 200 - 170 = 30$.',
        title: 'Coffee vs. Tea Survey (U = 200)',
        chart_type: 'venn',
        chart_categories: '["Coffee","Tea"]',
        chart_data: '[80,40,50,"?"]',
        table_data: '{"headers":["Region","Count"],"rows":[["Only Coffee","80"],["Both","40"],["Only Tea","50"],["Neither","?"]]}',
        passage_id: '',
        passage_title: '',
        passage_text: '',
        image_url: ''
      },
      {
        subtopic_name: 'Reading Comprehension',
        difficulty_level: 'Medium',
        question_text: 'According to the passage, what is the primary role of human oversight in high-volume AI workflows?',
        option_1: 'Replacing automated queues completely',
        option_2: 'Handling edge cases and verifying critical decisions',
        option_3: 'Disabling audit logs',
        option_4: 'Increasing latency manually',
        option_5: '',
        correct_option_number: 2,
        solution_explanation: 'Human-in-the-loop oversight ensures edge cases and high-impact decisions are reviewed accurately.',
        title: '',
        chart_type: '',
        chart_categories: '',
        chart_data: '',
        table_data: '',
        passage_id: 'PSG_HITL_01',
        passage_title: 'Human-in-the-Loop Operations',
        passage_text: 'High-volume operational systems combine automated triage with human review for ambiguous or high-risk cases, preserving speed while maintaining accountability.',
        image_url: ''
      }
    ];

    const worksheet = XLSX.utils.json_to_sheet(sampleData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'QuestionsTemplate');
    XLSX.writeFile(workbook, 'tryvo_all_question_types_template.xlsx');
  };

  const handleFileChange = (e) => {
    const uploadedFile = e.target.files[0];
    if (!uploadedFile) return;
    setFile(uploadedFile);
    setStatusMessage('Validating rows for 4/5 options, charts, Venn diagrams, passages, and images...');

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const bstr = evt.target.result;
        const workbook = XLSX.read(bstr, { type: 'binary' });
        const wsname = workbook.SheetNames[0];
        const ws = workbook.Sheets[wsname];
        const data = XLSX.utils.sheet_to_json(ws);

        const valid = [];
        const invalid = [];

        data.forEach((row, index) => {
          const errors = [];
          const subName = row.subtopic_name;
          const qText = row.question_text;
          const opt1 = row.option_1;
          const opt2 = row.option_2;
          const correctNum = Number(row.correct_option_number);

          if (!subName || String(subName).trim() === '') errors.push('Missing subtopic_name');
          if (!qText || String(qText).trim() === '') errors.push('Missing question_text');
          if (
            opt1 === undefined ||
            opt1 === null ||
            String(opt1).trim() === '' ||
            opt2 === undefined ||
            opt2 === null ||
            String(opt2).trim() === ''
          ) {
            errors.push('Requires at least option_1 and option_2');
          }
          if (!correctNum || correctNum < 1 || correctNum > 5) {
            errors.push('correct_option_number must be between 1 and 5');
          }

          if (errors.length > 0) {
            invalid.push({ rowNumber: index + 2, data: row, errors });
          } else {
            valid.push({ rowNumber: index + 2, data: row });
          }
        });

        setValidRows(valid);
        setInvalidRows(invalid);
        setStatusMessage(`Validation complete: ${valid.length} valid rows ready, ${invalid.length} rejected.`);
      } catch (err) {
        console.error(err);
        setStatusMessage('Error parsing Excel/CSV file format.');
        setValidRows([]);
        setInvalidRows([]);
      }
    };
    reader.readAsBinaryString(uploadedFile);
  };

  const handleUpload = async () => {
    if (validRows.length === 0) {
      setStatusMessage('No valid rows available to import.');
      return;
    }

    setLoading(true);
    setStatusMessage(`Preparing ${validRows.length} questions for upload...`);

    try {
      const { data: existingSubtopics } = await supabase
        .from('subtopics')
        .select('subtopic_id, subtopic_name');

      const subtopicMap = new Map();
      existingSubtopics?.forEach((sub) => {
        subtopicMap.set(String(sub.subtopic_name || '').toLowerCase().trim(), sub.subtopic_id);
      });

      const passagesToUpsert = new Map();
      const questionsToInsert = [];
      const allOptionRows = [];
      let successCount = 0;

      for (const item of validRows) {
        const row = item.data;
        const subtopicName = String(row.subtopic_name || 'General Practice').trim();
        const difficulty = String(row.difficulty_level || 'Medium').trim();
        const qText = String(row.question_text || '').trim();
        const explanation = String(row.solution_explanation || 'Standard solution.').trim();
        const correctNum = Number(row.correct_option_number);

        if (!qText) continue;

        let targetSubtopicId = subtopicMap.get(subtopicName.toLowerCase());
        if (!targetSubtopicId) {
          targetSubtopicId = 'SUB_' + Math.random().toString(36).substring(2, 9);
          const { error: subErr } = await supabase.from('subtopics').insert([
            { subtopic_id: targetSubtopicId, subtopic_name: subtopicName }
          ]);
          if (subErr) throw subErr;
          subtopicMap.set(subtopicName.toLowerCase(), targetSubtopicId);
        }

        let resolvedPassageId = null;
        const rawPassageText = row.passage_text ? String(row.passage_text).trim() : '';
        const rawPassageId = row.passage_id ? String(row.passage_id).trim() : '';
        const rawPassageTitle = row.passage_title ? String(row.passage_title).trim() : '';

        if (rawPassageText || rawPassageId) {
          resolvedPassageId = rawPassageId || 'PSG_' + Math.random().toString(36).substring(2, 9);
          if (rawPassageText && !passagesToUpsert.has(resolvedPassageId)) {
            passagesToUpsert.set(resolvedPassageId, {
              passage_id: resolvedPassageId,
              passage_text: rawPassageText,
              ...(rawPassageTitle ? { title: rawPassageTitle } : {})
            });
          }
        }

        const explicitType = row.chart_type ? String(row.chart_type).trim().toLowerCase() : null;
        const parsedCats = parseMaybeJson(row.chart_categories);
        const parsedData = parseMaybeJson(row.chart_data);
        const parsedTable = parseMaybeJson(row.table_data);
        const autoChart = extractChartFromText(qText, explicitType);

        const numericData = Array.isArray(parsedData)
          ? explicitType === 'venn'
            ? parsedData.map((v) => (v === null || v === undefined ? '' : v))
            : parsedData
                .map((n) => Number(String(n).replace(/[^0-9.-]/g, '')))
                .filter((n) => !Number.isNaN(n))
          : autoChart?.chart_data || null;

        const finalCategories = Array.isArray(parsedCats)
          ? parsedCats.map(String)
          : autoChart?.chart_categories || (numericData ? numericData.map((_, i) => `Item ${i + 1}`) : null);

        const finalChartType =
          explicitType || autoChart?.chart_type || (numericData && numericData.length > 0 ? 'bar' : null);

        const questionId = 'Q_' + Math.random().toString(36).substring(2, 11);
        const questionRecord = {
          question_id: questionId,
          subtopic_id: targetSubtopicId,
          question_text: qText,
          difficulty_level: difficulty,
          solution_explanation: explanation
        };

        if (resolvedPassageId) questionRecord.passage_id = resolvedPassageId;
        if (row.image_url && String(row.image_url).trim() !== '') {
          questionRecord.image_url = String(row.image_url).trim();
        }
        if (row.title && String(row.title).trim() !== '') {
          questionRecord.title = String(row.title).trim();
        }
        if (finalChartType) questionRecord.chart_type = finalChartType;
        if (finalCategories) questionRecord.chart_categories = finalCategories;
        if (numericData && numericData.length > 0) questionRecord.chart_data = numericData;
        if (parsedTable && typeof parsedTable === 'object') questionRecord.table_data = parsedTable;

        questionsToInsert.push(questionRecord);

        const optionCols = [row.option_1, row.option_2, row.option_3, row.option_4, row.option_5];
        optionCols.forEach((optVal, idx) => {
          if (optVal !== undefined && optVal !== null && String(optVal).trim() !== '') {
            const optIdx = idx + 1;
            allOptionRows.push({
              option_id: 'OPT_' + Math.random().toString(36).substring(2, 11),
              question_id: questionId,
              option_text: String(optVal).trim(),
              is_correct: correctNum === optIdx,
              option_index: optIdx
            });
          }
        });

        successCount++;
      }

      if (passagesToUpsert.size > 0) {
        setStatusMessage('Uploading reading comprehension passages...');
        const passageList = Array.from(passagesToUpsert.values());
        for (let i = 0; i < passageList.length; i += 100) {
          const chunk = passageList.slice(i, i + 100);
          let { error: pErr } = await supabase.from('passages').upsert(chunk);
          if (pErr && /column .* does not exist/i.test(pErr.message || '')) {
            const minimalPassages = chunk.map(({ passage_id, passage_text }) => ({ passage_id, passage_text }));
            const retry = await supabase.from('passages').upsert(minimalPassages);
            pErr = retry.error;
          }
          if (pErr) throw pErr;
        }
      }

      setStatusMessage('Uploading questions...');
      for (let i = 0; i < questionsToInsert.length; i += 100) {
        const chunk = questionsToInsert.slice(i, i + 100);
        let { error: qErr } = await supabase.from('questions').insert(chunk);

        if (
          qErr &&
          (/column .* does not exist/i.test(qErr.message || '') ||
            /could not find the .* column/i.test(qErr.message || ''))
        ) {
          const minimalChunk = chunk.map(
            ({ question_id, subtopic_id, question_text, difficulty_level, solution_explanation, passage_id, image_url }) => {
              const obj = {
                question_id,
                subtopic_id,
                question_text,
                difficulty_level,
                solution_explanation
              };
              if (passage_id) obj.passage_id = passage_id;
              if (image_url) obj.image_url = image_url;
              return obj;
            }
          );
          const retry = await supabase.from('questions').insert(minimalChunk);
          qErr = retry.error;
        }

        if (qErr) throw qErr;
      }

      setStatusMessage('Uploading answer options...');
      for (let i = 0; i < allOptionRows.length; i += 100) {
        const chunk = allOptionRows.slice(i, i + 100);
        const { error: optErr } = await supabase.from('question_options').insert(chunk);
        if (optErr) throw optErr;
      }

      setStatusMessage(`Successfully uploaded ${successCount} questions across MCQ, charts, Venn diagrams, and passages!`);
      setFile(null);
      setValidRows([]);
      setInvalidRows([]);
    } catch (err) {
      console.error(err);
      setStatusMessage('Upload failed: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="flex-1 bg-[oklch(0.16_0.03_265)] text-[oklch(0.96_0.012_265)] flex items-center justify-center p-4 font-sans min-h-[80vh]">
        <div className="w-full max-w-sm bg-[oklch(0.23_0.045_265)] border border-white/10 rounded-2xl p-6 shadow-2xl space-y-4">
          <div className="flex items-center gap-2 justify-center mb-2">
            <div className="w-8 h-8 bg-[oklch(0.94_0.21_118)] text-[oklch(0.16_0.03_265)] font-black flex items-center justify-center rounded-xl text-sm font-['Archivo_Black']">T</div>
            <span className="font-extrabold tracking-tighter text-lg font-['Archivo_Black']">TRYVO</span>
          </div>
          <h2 className="text-xs font-mono tracking-[0.15em] text-center text-[oklch(0.68_0.04_265)] uppercase">Admin Access Required</h2>

          {authError && (
            <div className="p-2.5 bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs rounded-xl text-center font-mono">
              {authError}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <input
              type="password"
              placeholder="ENTER ADMIN PASSWORD"
              value={passwordInput}
              onChange={(e) => setPasswordInput(e.target.value)}
              className="w-full bg-[oklch(0.16_0.03_265)] border border-white/10 rounded-xl p-3 text-sm text-[oklch(0.96_0.012_265)] font-mono focus:outline-none focus:border-[oklch(0.94_0.21_118)]"
            />
            <button
              type="submit"
              className="w-full py-3 bg-[oklch(0.94_0.21_118)] text-[oklch(0.16_0.03_265)] font-mono font-bold uppercase tracking-[0.15em] text-xs rounded-xl transition cursor-pointer"
            >
              Authenticate →
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 bg-[oklch(0.16_0.03_265)] text-[oklch(0.96_0.012_265)] p-6 sm:p-12 flex flex-col items-center font-sans">
      <div className="w-full max-w-3xl bg-[oklch(0.23_0.045_265)] border border-white/10 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6">
        <div className="flex justify-between items-center border-b border-white/10 pb-4">
          <div className="flex gap-2 font-mono text-xs">
            <button
              onClick={() => setAdminTab('uploader')}
              className={`px-4 py-2 rounded-xl uppercase font-bold transition cursor-pointer ${
                adminTab === 'uploader' ? 'bg-[oklch(0.94_0.21_118)] text-[oklch(0.16_0.03_265)]' : 'bg-[oklch(0.16_0.03_265)] text-[oklch(0.68_0.04_265)]'
              }`}
            >
              Uploader
            </button>
            <button
              onClick={() => {
                setAdminTab('analytics');
                fetchAnalyticsData();
              }}
              className={`px-4 py-2 rounded-xl uppercase font-bold transition cursor-pointer ${
                adminTab === 'analytics' ? 'bg-[oklch(0.94_0.21_118)] text-[oklch(0.16_0.03_265)]' : 'bg-[oklch(0.16_0.03_265)] text-[oklch(0.68_0.04_265)]'
              }`}
            >
              Analytics
            </button>
          </div>

          <button
            onClick={() => setIsAuthenticated(false)}
            className="px-3.5 py-2 bg-rose-500/10 text-rose-400 font-mono text-[11px] uppercase font-bold rounded-xl border border-rose-500/30 cursor-pointer"
          >
            Lock Out
          </button>
        </div>

        {adminTab === 'uploader' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <div>
                <h2 className="text-xl font-black font-['Archivo_Black'] tracking-tight">BULK SUBTOPIC INGESTION</h2>
                <p className="text-xs font-mono text-[oklch(0.68_0.04_265)] mt-1 uppercase">MCQ • Charts • Venn Diagrams • Passages • Images</p>
              </div>
              <button
                onClick={downloadTemplate}
                className="px-4 py-2 bg-[oklch(0.16_0.03_265)] text-[oklch(0.94_0.21_118)] font-mono text-xs uppercase font-bold rounded-xl border border-[oklch(0.94_0.21_118)]/30 cursor-pointer"
              >
                ↓ Template Sheet
              </button>
            </div>

            {statusMessage && (
              <div className="p-3.5 rounded-xl text-xs font-mono bg-[oklch(0.16_0.03_265)] border border-white/10 text-[oklch(0.94_0.21_118)]">
                {statusMessage}
              </div>
            )}

            {invalidRows.length > 0 && (
              <div className="p-4 rounded-xl text-xs font-mono bg-rose-500/10 border border-rose-500/30 text-rose-300 space-y-1 max-h-40 overflow-y-auto">
                <div className="font-bold uppercase">Rejected Rows:</div>
                {invalidRows.map((item) => (
                  <div key={item.rowNumber}>
                    Row {item.rowNumber}: {item.errors.join(', ')}
                  </div>
                ))}
              </div>
            )}

            <div className="border-2 border-dashed border-white/10 rounded-2xl p-8 text-center bg-[oklch(0.16_0.03_265)]/50 relative group cursor-pointer">
              <input type="file" accept=".xlsx, .xls, .csv" onChange={handleFileChange} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
              <div className="space-y-2 pointer-events-none">
                <div className="w-12 h-12 mx-auto rounded-2xl bg-[oklch(0.94_0.21_118)]/10 flex items-center justify-center text-[oklch(0.94_0.21_118)] text-xl">📂</div>
                <p className="font-mono text-xs uppercase text-white font-bold">{file ? file.name : 'Drop Excel/CSV dataset or browse'}</p>
              </div>
            </div>

            <button
              onClick={handleUpload}
              disabled={loading || validRows.length === 0}
              className="w-full py-4 bg-[oklch(0.94_0.21_118)] text-[oklch(0.16_0.03_265)] font-mono text-xs uppercase font-extrabold rounded-xl transition disabled:opacity-40 cursor-pointer"
            >
              {loading ? 'UPLOADING...' : `DEPLOY ${validRows.length} QUESTIONS →`}
            </button>
          </div>
        )}

        {adminTab === 'analytics' && (
          <div className="space-y-6 font-mono text-xs">
            <h2 className="text-xl font-black font-['Archivo_Black']">TELEMETRY</h2>
            <p>Total Visits: {totalVisits}</p>
            {analyticsLoading ? (
              <p className="opacity-70">Loading visitor breakdown...</p>
            ) : (
              townStats.map((item) => (
                <div key={item.town} className="flex justify-between py-1 border-b border-white/10">
                  <span>{item.town}</span>
                  <span>{item.count}</span>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}