import { AlertTriangle, CheckCircle2, Info, RefreshCw, Send, X } from 'lucide-react';
import React, { useState } from 'react';
import { useWorkspace } from '../context/WorkspaceContext';

const QUICK_PROMPTS = [
  'Why did verification fail?',
  'Compare pathways',
  'Explain uncertainty bounds',
  'Suggest next experiment',
];

export function ResearchAssistantDrawer() {
  const { assistantOpen, setAssistantOpen, assistantData, refreshAssistant } = useWorkspace();
  const [question, setQuestion] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!assistantOpen) return null;

  const handleAsk = async (promptText: string) => {
    setSubmitting(true);
    try {
      await refreshAssistant(promptText);
    } finally {
      setSubmitting(false);
    }
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim()) return;
    handleAsk(question.trim());
  };

  return (
    <aside
      aria-label="Deterministic Scientific Research Assistant"
      className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-[#E2E8F0] bg-white shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
        <div>
          <h2 className="font-display text-base font-bold text-[#172033]">
            Deterministic Research Assistant
          </h2>
          <p className="mt-0.5 font-mono text-[11px] text-[#64748B]">
            Model-Driven Analysis · Zero External LLM Calls
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleAsk('')}
            title="Re-audit active state"
            className="rounded border border-[#E2E8F0] p-1.5 text-[#64748B] transition-colors hover:border-[#0891B2] hover:text-[#0891B2]"
          >
            <RefreshCw className={`h-4 w-4 ${submitting ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => setAssistantOpen(false)}
            aria-label="Close research assistant"
            className="rounded border border-[#E2E8F0] p-1.5 text-[#64748B] transition-colors hover:text-[#172033]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Deterministic Question Form & Quick Prompts */}
      <div className="border-b border-[#E2E8F0] bg-[#F7F9FC] px-5 py-3">
        <form onSubmit={onSubmit} className="flex items-center gap-2">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about failures, pathways, uncertainty..."
            className="min-w-0 flex-1 rounded border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs text-[#172033] placeholder-[#94A3B8] focus:border-[#0891B2] focus:outline-none"
          />
          <button
            type="submit"
            disabled={submitting}
            className="flex items-center gap-1 rounded bg-[#0891B2] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#0E7490] whitespace-nowrap shrink-0"
          >
            <Send className="h-3.5 w-3.5" />
            Query
          </button>
        </form>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {QUICK_PROMPTS.map((qp) => (
            <button
              key={qp}
              type="button"
              onClick={() => {
                setQuestion(qp);
                handleAsk(qp);
              }}
              className="rounded border border-[#E2E8F0] bg-white px-2 py-1 text-[11px] font-medium text-[#64748B] transition-colors hover:border-[#0891B2] hover:text-[#0891B2] whitespace-nowrap shrink-0"
            >
              {qp}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-5">
        {assistantData ? (
          <>
            {assistantData.directAnswer && (
              <div className="rounded-lg border border-cyan-200 bg-cyan-50/70 p-4">
                <div className="font-mono text-[11px] font-semibold text-[#0891B2] uppercase">
                  Direct Analytical Response
                  {assistantData.questionAnswered ? ` · "${assistantData.questionAnswered}"` : ''}
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-[#172033]">
                  {assistantData.directAnswer}
                </p>
              </div>
            )}

            <div className="rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] p-3.5">
              <div className="text-xs font-semibold text-[#64748B]">Active Workspace Audit</div>
              <p className="mt-1 text-sm leading-relaxed text-[#172033]">
                {assistantData.summary}
              </p>
              <div className="mt-2 font-mono text-[11px] text-[#94A3B8]">
                Evaluated {new Date(assistantData.generatedAt).toLocaleTimeString()} ·{' '}
                {assistantData.engineMode}
              </div>
            </div>

            <div className="space-y-3">
              {assistantData.findings.map((finding) => {
                const icon =
                  finding.severity === 'CRITICAL' ? (
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" />
                  ) : finding.severity === 'WARNING' ? (
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" />
                  ) : (
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0891B2]" />
                  );

                const labelTone =
                  finding.severity === 'CRITICAL'
                    ? 'text-[#DC2626]'
                    : finding.severity === 'WARNING'
                      ? 'text-[#D97706]'
                      : 'text-[#0891B2]';

                return (
                  <div
                    key={finding.id}
                    className="rounded-lg border border-[#E2E8F0] bg-white p-4"
                  >
                    <div className="flex items-start gap-2.5">
                      {icon}
                      <div className="min-w-0 flex-1">
                        <div className={`font-mono text-[11px] font-semibold ${labelTone}`}>
                          {finding.severity} · {finding.category.replace(/_/g, ' ')}
                        </div>
                        <h3 className="mt-1 text-sm font-semibold text-[#172033]">
                          {finding.title}
                        </h3>
                        <p className="mt-1.5 text-xs leading-relaxed text-[#64748B]">
                          {finding.explanation}
                        </p>
                        <div className="mt-2.5 border-t border-[#E2E8F0] pt-2 text-[11px] text-[#64748B]">
                          <span className="font-semibold text-[#172033]">Evidence: </span>
                          {finding.evidenceBasis}
                        </div>
                        <div className="mt-1.5 flex items-start gap-1.5 text-[11px] font-medium text-[#059669]">
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          <span>{finding.recommendedAction}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <div className="rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] p-4 text-sm text-[#64748B]">
            Running deterministic physical and mass-balance audit...
          </div>
        )}
      </div>

      <div className="border-t border-[#E2E8F0] bg-[#F7F9FC] px-5 py-3 text-[11px] text-[#64748B]">
        All diagnostics derive deterministically from stored workspace equations, Arrhenius bounds,
        and conservation laws. Zero external LLM calls.
      </div>
    </aside>
  );
}
