import { AlertTriangle, CheckCircle2, Info, RefreshCw, Send, X } from 'lucide-react';
import React, { useState } from 'react';
import { useWorkspace } from '../context/WorkspaceContext';

const QUICK_PROMPTS = [
  'Why did verification fail?',
  'Compare pathways',
  'Explain uncertainty bounds',
  'Compare two simulation runs',
  'Check missing material data',
  'Can we achieve absolute zero impact?',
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
      className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-[#D8E6FB] bg-white shadow-[0_24px_48px_-12px_rgba(30,58,154,0.28)]"
    >
      <div className="flex items-center justify-between border-b border-[#E4EEFD] px-5 py-4">
        <div>
          <h2 className="font-display text-base font-bold text-[#172033]">
            Deterministic Research Assistant
          </h2>
          <p className="mt-0.5 font-mono text-[11px] text-[#5B6B86]">
            Model-Driven Analysis · Zero External LLM Calls
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleAsk('')}
            title="Re-audit active state"
            className="rounded-xl border border-[#D8E6FB] p-1.5 text-[#5B6B86] transition-colors hover:border-[#1E3A9A] hover:text-[#1E3A9A]"
          >
            <RefreshCw className={`h-4 w-4 ${submitting ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => setAssistantOpen(false)}
            aria-label="Close research assistant"
            className="rounded-xl border border-[#D8E6FB] p-1.5 text-[#5B6B86] transition-colors hover:text-[#172033]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Deterministic Question Form & Quick Prompts */}
      <div className="border-b border-[#E4EEFD] bg-[#F2F7FF] px-5 py-3">
        <form onSubmit={onSubmit} className="flex items-center gap-2">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about failures, pathways, uncertainty..."
            className="min-w-0 flex-1 rounded-xl border border-[#D8E6FB] bg-white px-3 py-1.5 text-xs text-[#172033] placeholder-[#8A99B2] focus:border-[#1E3A9A] focus:outline-none"
          />
          <button
            type="submit"
            disabled={submitting}
            className="flex items-center gap-1 rounded-xl bg-[#1E3A9A] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#172E7D] whitespace-nowrap shrink-0"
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
              className="rounded-lg border border-[#D8E6FB] bg-white px-2 py-1 text-[11px] font-medium text-[#5B6B86] transition-colors hover:border-[#1E3A9A] hover:text-[#1E3A9A] whitespace-nowrap shrink-0"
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
              <div className="rounded-2xl bg-[#1E3A9A] p-4 text-white shadow-sm">
                <div className="font-mono text-[11px] font-semibold text-[#FDE047] uppercase">
                  Direct Analytical Response
                  {assistantData.questionAnswered ? ` · "${assistantData.questionAnswered}"` : ''}
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-[#E8EEFF]">
                  {assistantData.directAnswer}
                </p>
              </div>
            )}

            <div className="rounded-2xl border border-[#D8E6FB] bg-[#F2F7FF] p-3.5">
              <div className="text-xs font-semibold text-[#5B6B86]">Active Workspace Audit</div>
              <p className="mt-1 text-sm leading-relaxed text-[#172033]">
                {assistantData.summary}
              </p>
              <div className="mt-2 font-mono text-[11px] text-[#8A99B2]">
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
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#1E3A9A]" />
                  );

                const labelTone =
                  finding.severity === 'CRITICAL'
                    ? 'text-[#DC2626]'
                    : finding.severity === 'WARNING'
                      ? 'text-[#D97706]'
                      : 'text-[#1E3A9A]';

                return (
                  <div
                    key={finding.id}
                    className="rounded-2xl border border-[#D8E6FB] bg-white p-4 shadow-xs"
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
                        <p className="mt-1.5 text-xs leading-relaxed text-[#5B6B86]">
                          {finding.explanation}
                        </p>
                        <div className="mt-2.5 border-t border-[#E4EEFD] pt-2 text-[11px] text-[#5B6B86]">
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
          <div className="rounded-2xl border border-[#D8E6FB] bg-[#F2F7FF] p-4 text-sm text-[#5B6B86]">
            Running deterministic physical and mass-balance audit...
          </div>
        )}
      </div>

      <div className="border-t border-[#E4EEFD] bg-[#F2F7FF] px-5 py-3 text-[11px] text-[#5B6B86]">
        All diagnostics derive deterministically from stored workspace equations, Arrhenius bounds,
        and conservation laws. Zero external LLM calls.
      </div>
    </aside>
  );
}
