import { ArrowRight } from 'lucide-react';
import { useState } from 'react';
import { useWorkspace } from '../context/WorkspaceContext';

function StatisticsGraphic() {
  return (
    <svg
      viewBox="0 0 220 190"
      className="h-44 w-48 drop-shadow-[0_14px_24px_rgba(30,58,154,0.16)]"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="pzSphereChrome" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="45%" stopColor="#DDE6F5" />
          <stop offset="100%" stopColor="#7E90B0" />
        </radialGradient>
        <radialGradient id="pzSphereGold" cx="35%" cy="28%" r="72%">
          <stop offset="0%" stopColor="#FDE68A" />
          <stop offset="50%" stopColor="#FBBF24" />
          <stop offset="100%" stopColor="#D97706" />
        </radialGradient>
        <linearGradient id="pzPieBlue" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#85B8FF" />
          <stop offset="55%" stopColor="#4C9AFF" />
          <stop offset="100%" stopColor="#1E5CE6" />
        </linearGradient>
        <linearGradient id="pzPieDepth" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#2667F0" />
          <stop offset="100%" stopColor="#163FA8" />
        </linearGradient>
      </defs>

      {/* Chrome sphere top-left */}
      <circle cx="72" cy="48" r="19" fill="url(#pzSphereChrome)" />
      {/* Large golden orb right */}
      <circle cx="164" cy="112" r="28" fill="url(#pzSphereGold)" />
      {/* Floating amber wedge top-left */}
      <path
        d="M84 52 C60 52 44 68 44 90 L84 90 Z"
        fill="url(#pzSphereGold)"
        transform="translate(-4,-8)"
      />
      {/* Small gold bead */}
      <circle cx="118" cy="60" r="8" fill="url(#pzSphereGold)" />

      {/* 3D Blue Pie Chart Base Depth */}
      <path
        d="M104 66 A48 48 0 1 1 56 114 L56 126 A48 48 0 1 0 152 114 L152 102 Z"
        fill="url(#pzPieDepth)"
      />
      {/* 3D Blue Pie Chart Top Face */}
      <path
        d="M104 108 L104 60 A48 48 0 1 1 56 108 Z"
        fill="url(#pzPieBlue)"
        stroke="#A5CBFF"
        strokeWidth="1.5"
      />

      {/* Tactile chrome sine waves lower-left */}
      <g fill="none" stroke="url(#pzSphereChrome)" strokeWidth="6.5" strokeLinecap="round">
        <path d="M40 132 Q50 123 60 132 T80 132 T100 132" />
        <path d="M40 148 Q50 139 60 148 T80 148 T100 148" />
        <path d="M40 164 Q50 155 60 164 T80 164 T100 164" />
      </g>
    </svg>
  );
}

function PackageGraphic() {
  return (
    <svg
      viewBox="0 0 220 190"
      className="h-44 w-48 drop-shadow-[0_14px_24px_rgba(217,119,6,0.18)]"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="pzAmberPocket" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FDE047" />
          <stop offset="50%" stopColor="#FBBF24" />
          <stop offset="100%" stopColor="#E18D06" />
        </linearGradient>
        <linearGradient id="pzAmberInside" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#B45309" />
        </linearGradient>
        <linearGradient id="pzFrostedSheet" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.96" />
          <stop offset="60%" stopColor="#EEF5FF" stopOpacity="0.88" />
          <stop offset="100%" stopColor="#DBEAFE" stopOpacity="0.82" />
        </linearGradient>
        <linearGradient id="pzLockChrome" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="45%" stopColor="#D7E2F1" />
          <stop offset="100%" stopColor="#8597B2" />
        </linearGradient>
      </defs>

      {/* Back sleeve rim */}
      <rect x="46" y="82" width="128" height="72" rx="18" fill="url(#pzAmberInside)" />

      {/* Frosted glass specification sheet */}
      <rect
        x="66"
        y="26"
        width="88"
        height="104"
        rx="14"
        fill="url(#pzFrostedSheet)"
        stroke="#FFFFFF"
        strokeWidth="2.5"
      />
      {/* Glass spec lines */}
      <rect x="82" y="48" width="56" height="6" rx="3" fill="#4C9AFF" />
      <rect x="82" y="64" width="56" height="6" rx="3" fill="#63A8FF" />
      <rect x="82" y="80" width="44" height="6" rx="3" fill="#88BFFF" />

      {/* Front golden protective sleeve */}
      <path
        d="M46 92 C46 84 54 82 62 87 L110 116 L158 87 C166 82 174 84 174 92 L174 140 C174 156 162 166 146 166 L74 166 C58 166 46 156 46 140 Z"
        fill="url(#pzAmberPocket)"
      />

      {/* Sculpted silver padlock */}
      <path
        d="M97 118 V105 C97 96 123 96 123 105 V118"
        fill="none"
        stroke="url(#pzLockChrome)"
        strokeWidth="7.5"
        strokeLinecap="round"
      />
      <circle cx="110" cy="134" r="22" fill="url(#pzLockChrome)" stroke="#FFFFFF" strokeWidth="1.5" />
      <rect x="107" y="128" width="6" height="12" rx="3" fill="#7D8FA9" />
    </svg>
  );
}

function NotificationGraphic() {
  return (
    <svg
      viewBox="0 0 220 190"
      className="h-44 w-48 drop-shadow-[0_16px_28px_rgba(9,20,74,0.38)]"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="pzBubbleSky" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#89C2FF" />
          <stop offset="55%" stopColor="#4C9AFF" />
          <stop offset="100%" stopColor="#2664E8" />
        </linearGradient>
        <linearGradient id="pzBellGold" x1="20%" y1="0%" x2="80%" y2="100%">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="45%" stopColor="#FBBF24" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
        <radialGradient id="pzClapperChrome" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="50%" stopColor="#DBE4F3" />
          <stop offset="100%" stopColor="#7C8FA9" />
        </radialGradient>
      </defs>

      {/* Rounded 3D Speech Bubble */}
      <path
        d="M46 56 C46 43 56 34 69 34 L154 34 C167 34 176 43 176 56 L176 118 C176 131 167 140 154 140 L146 140 L146 164 L120 140 L69 140 C56 140 46 131 46 118 Z"
        fill="url(#pzBubbleSky)"
        stroke="#9ECAFF"
        strokeWidth="1.5"
      />

      {/* Clapper Sphere */}
      <circle cx="108" cy="121" r="11" fill="url(#pzClapperChrome)" />

      {/* Bell Crown */}
      <circle cx="114" cy="54" r="6" fill="url(#pzClapperChrome)" />

      {/* Tilted 3D Amber Notification Bell */}
      <g transform="rotate(8 112 92)">
        <path
          d="M84 96 C84 72 95 57 112 57 C129 57 140 72 140 96 L148 109 C150 113 147 118 141 118 L83 118 C77 118 74 113 76 109 Z"
          fill="url(#pzBellGold)"
        />
        <ellipse cx="112" cy="113" rx="34" ry="8" fill="#F59E0B" opacity="0.55" />
      </g>

      {/* Three Golden Stars */}
      <path
        d="M78 18 L82 27 L92 28 L85 35 L87 45 L78 40 L69 45 L71 35 L64 28 L74 27 Z"
        fill="url(#pzBellGold)"
      />
      <path
        d="M54 66 L57 72 L64 73 L59 78 L60 85 L54 81 L48 85 L49 78 L44 73 L51 72 Z"
        fill="url(#pzBellGold)"
      />
      <path
        d="M158 92 L161 98 L168 99 L163 104 L164 111 L158 107 L152 111 L153 104 L148 99 L155 98 Z"
        fill="url(#pzBellGold)"
      />
    </svg>
  );
}

export function LandingPage() {
  const { navigate, materials, experiments, models } = useWorkspace();
  const [activeCard, setActiveCard] = useState<0 | 1 | 2>(1);

  const engines = [
    {
      index: '01',
      name: 'Material Formation Engine',
      summary:
        'Computes conformal shell geometry, cellular Gibson-Ashby lattice mass, surface area, formation duration, and processing enthalpy.',
      status: 'Analytically Verified',
    },
    {
      index: '02',
      name: 'Adaptive Protection Engine',
      summary:
        'Evaluates impact deceleration, Euler-Bernoulli lid deflection, thin-wall buckling safety factor, thermal lag, and ASTM-style WVTR moisture ingress.',
      status: 'Reduced-Order Estimate',
    },
    {
      index: '03',
      name: 'Material Intelligence Engine',
      summary:
        'Tracks composition, crosslink integrity, environmental exposure boundaries (pH, RH, oxygen), and remaining useful lifetime.',
      status: 'Literature Calibrated',
    },
    {
      index: '04',
      name: 'Controlled Zeroing Engine',
      summary:
        'Compares physical disassembly, triggered depolymerization, chelation, recovery, electronic deactivation, and data erasure pathways.',
      status: 'Arrhenius Kinetics',
    },
    {
      index: '05',
      name: 'Zero-Trace Verification Engine',
      summary:
        'Enforces strict mass conservation (Initial = Recovered + Residual + Unaccounted) against calibrated analytical Limits of Detection and Quantitation.',
      status: 'Empirical Metrology',
    },
  ];

  const epistemicTiers = [
    {
      tier: 'Established Science',
      detail:
        'Mass conservation, Arrhenius thermal scaling, Euler-Bernoulli beam bending, and PVA/alginate/Diels-Alder polymer literature parameters.',
    },
    {
      tier: 'Emerging Technology',
      detail:
        'Triggered cyclic poly(phthalaldehyde) depolymerization and hydrolyzable Mg–SiO2 transient electronic traces.',
    },
    {
      tier: 'Experimental Hypothesis',
      detail:
        'Stability–transience balance pairing hydrophobic lipid barriers with rapid post-scoring aqueous separation.',
    },
    {
      tier: 'Computational Approximation',
      detail:
        'Lumped-parameter impact, buckling, thermal capacitance, and seeded Monte Carlo priors substituting for nonlinear 3D FEA or molecular dynamics.',
    },
    {
      tier: 'Long-Term Theoretical Limit',
      detail:
        'Absolute zero physical, chemical, informational, and energetic footprint is treated strictly as an asymptotic limit, not an achieved capability.',
    },
  ];

  const showcaseCards = [
    {
      idx: 0 as const,
      title: 'Statistics & Mass',
      description:
        'Strict gravimetric conservation across recovered, residual, and unaccounted mass.',
      cta: 'Next',
      targetRoute: '/verification' as const,
      dark: false,
      staggered: false,
      graphic: <StatisticsGraphic />,
    },
    {
      idx: 1 as const,
      title: 'The Package',
      description:
        'On-demand conformal shell geometry, lattice shock cushioning, and thermal buffering.',
      cta: 'Next',
      targetRoute: '/designer' as const,
      dark: false,
      staggered: true,
      graphic: <PackageGraphic />,
    },
    {
      idx: 2 as const,
      title: 'State Alerts',
      description:
        'Live protection thresholds, Arrhenius transformation curves, and verification telemetry.',
      cta: "Let's go",
      targetRoute: '/dashboard' as const,
      dark: true,
      staggered: false,
      graphic: <NotificationGraphic />,
    },
  ];

  return (
    <div className="min-h-screen bg-[#E6F1FF] text-[#172033]">
      {/* Strict 3-Zone Header */}
      <header className="border-b border-[#D8E6FB] bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-6 px-6 py-4">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="font-display text-lg font-bold tracking-tight text-[#1E3A9A] whitespace-nowrap shrink-0"
          >
            PACKAGE-ZERO
          </button>

          <nav className="hidden items-center gap-6 text-sm font-medium text-[#5B6B86] md:flex">
            <a
              href="#hypothesis"
              className="transition-colors hover:text-[#1E3A9A] whitespace-nowrap shrink-0"
            >
              Research Scope
            </a>
            <a
              href="#engines"
              className="transition-colors hover:text-[#1E3A9A] whitespace-nowrap shrink-0"
            >
              Scientific Engines
            </a>
            <a
              href="#epistemic"
              className="transition-colors hover:text-[#1E3A9A] whitespace-nowrap shrink-0"
            >
              Epistemic Basis
            </a>
            <button
              type="button"
              onClick={() => navigate('/materials')}
              className="transition-colors hover:text-[#1E3A9A] whitespace-nowrap shrink-0"
            >
              Material Library
            </button>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => navigate('/dashboard')}
              className="rounded-xl bg-[#1E3A9A] px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#172E7D] whitespace-nowrap shrink-0"
            >
              Open Workbench
            </button>
          </div>
        </div>
      </header>

      {/* Hero Intro + Staggered 3-Card Showcase */}
      <section id="hypothesis" className="mx-auto max-w-[1280px] px-6 pt-10 pb-14 md:pt-14">
        <div className="mx-auto max-w-3xl text-center">
          <p className="font-mono text-xs font-semibold tracking-wider text-[#1E3A9A] uppercase">
            Programmable Materials & Transient Packaging Research Platform
          </p>
          <h1 className="text-balance mt-3 font-display text-3xl font-bold leading-tight text-[#172033] md:text-5xl">
            Packaging investigated as a temporary, verifiable material state.
          </h1>
          <p className="mt-4 text-base leading-relaxed text-[#5B6B86]">
            Model on-demand conformal protection, kinetic transformation curves, and strict
            gravimetric mass-balance closure across calibrated analytical limits.
          </p>
        </div>

        {/* 3-Card Staggered Showcase matching reference aesthetic */}
        <div className="mx-auto mt-12 grid max-w-[1040px] items-stretch gap-7 md:grid-cols-3 md:pt-4">
          {showcaseCards.map((card) => {
            const isSelected = activeCard === card.idx;
            return (
              <div
                key={card.title}
                onClick={() => setActiveCard(card.idx)}
                className={`relative flex min-h-[465px] cursor-pointer flex-col justify-between rounded-[28px] p-7 transition-all duration-200 ${
                  card.staggered ? 'md:-translate-y-5' : ''
                } ${
                  card.dark
                    ? 'bg-[#1E3A9A] text-white shadow-[0_24px_48px_-14px_rgba(20,38,118,0.45)]'
                    : 'border border-[#DCE8FA] bg-white text-[#172033] shadow-[0_20px_44px_-16px_rgba(30,58,154,0.16)]'
                } ${isSelected ? 'ring-2 ring-[#4C9AFF] ring-offset-2 ring-offset-[#E6F1FF]' : ''}`}
              >
                {/* Top-right Skip link */}
                <div className="flex h-6 items-center justify-end">
                  {!card.dark && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate('/dashboard');
                      }}
                      className="text-xs font-semibold text-[#172033] transition-colors hover:text-[#1E3A9A]"
                    >
                      Skip
                    </button>
                  )}
                </div>

                {/* Centered 3D-shaded SVG Illustration */}
                <div className="my-2 flex items-center justify-center">{card.graphic}</div>

                {/* Centered Copy, 3-Dot Indicator, and CTA Button */}
                <div className="flex flex-col items-center text-center">
                  <h2
                    className={`font-display text-xl font-bold ${
                      card.dark ? 'text-white' : 'text-[#172033]'
                    }`}
                  >
                    {card.title}
                  </h2>
                  <p
                    className={`mt-2.5 max-w-[235px] text-xs leading-relaxed ${
                      card.dark ? 'text-[#CBD8FA]' : 'text-[#5B6B86]'
                    }`}
                  >
                    {card.description}
                  </p>

                  {/* 3-Dot Progress Indicator */}
                  <div className="mt-5 flex items-center justify-center gap-2" aria-hidden="true">
                    {[0, 1, 2].map((dotIdx) => (
                      <span
                        key={dotIdx}
                        className={`h-1.5 w-1.5 rounded-full transition-colors ${
                          card.idx === dotIdx
                            ? 'bg-[#EC6B99]'
                            : card.dark
                              ? 'bg-white/30'
                              : 'bg-[#F7C9DA]'
                        }`}
                      />
                    ))}
                  </div>

                  {/* Card Footer Action Button */}
                  {card.dark ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(card.targetRoute);
                      }}
                      className="mt-5 inline-flex min-w-[116px] items-center justify-center gap-1.5 rounded-xl bg-[#D8487E] px-6 py-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#C2376B] whitespace-nowrap"
                    >
                      {card.cta}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (activeCard === card.idx) {
                          navigate(card.targetRoute);
                        } else {
                          setActiveCard(((card.idx + 1) % 3) as 0 | 1 | 2);
                        }
                      }}
                      className="mt-5 inline-flex min-w-[116px] items-center justify-center rounded-xl border border-[#CBD8F5] bg-white px-6 py-2.5 text-xs font-semibold text-[#1E3A9A] transition-colors hover:border-[#1E3A9A] hover:bg-[#F2F7FF] whitespace-nowrap"
                    >
                      {card.cta}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Claim-to-Proof Summary Strip */}
        <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="pz-card p-5">
            <div className="text-xs font-medium text-[#5B6B86]">Documented Material Entries</div>
            <div className="mt-1 font-mono text-2xl font-bold text-[#172033] tabular-nums">
              {materials.length}
            </div>
            <div className="mt-1 text-xs text-[#5B6B86]">
              cPPA · PVA/MCC · Diels-Alder · Alginate · PLGA · Mg/SiO2
            </div>
          </div>
          <div className="pz-card p-5">
            <div className="text-xs font-medium text-[#5B6B86]">Registered Scientific Models</div>
            <div className="mt-1 font-mono text-2xl font-bold text-[#172033] tabular-nums">
              {models.length}
            </div>
            <div className="mt-1 text-xs text-[#5B6B86]">
              Explicit equations, validity domains & limitations
            </div>
          </div>
          <div className="rounded-2xl bg-[#1E3A9A] p-5 text-white shadow-[0_16px_32px_-12px_rgba(30,58,154,0.4)]">
            <div className="text-xs font-medium text-[#CBD8FA]">Mass Conservation Law</div>
            <div className="mt-1 font-mono text-sm font-semibold text-[#FDE047]">
              m₀ = m_rec + m_res + m_unacc
            </div>
            <div className="mt-1 text-xs text-[#CBD8FA]">
              Strict gravimetric, LOD/LOQ & uncertainty propagation
            </div>
          </div>
          <div className="pz-card p-5">
            <div className="text-xs font-medium text-[#5B6B86]">Stored Research Protocols</div>
            <div className="mt-1 font-mono text-2xl font-bold text-[#172033] tabular-nums">
              {experiments.length}
            </div>
            <div className="mt-1 text-xs text-[#5B6B86]">
              Zero fabricated measurements; origin explicitly tagged
            </div>
          </div>
        </div>
      </section>

      {/* Five Interconnected Engines */}
      <section id="engines" className="mx-auto max-w-[1280px] border-t border-[#D8E6FB] px-6 py-12">
        <div className="max-w-2xl">
          <h2 className="font-display text-2xl font-bold text-[#172033]">
            Five Interconnected Computational & Verification Engines
          </h2>
          <p className="mt-2 text-sm text-[#5B6B86]">
            Design parameters propagate deterministically from 3D geometry formation through
            mechanical/thermal protection into kinetic transformation and analytical verification.
          </p>
        </div>

        <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {engines.map((eng) => (
            <div key={eng.index} className="pz-card p-5">
              <div className="flex items-center justify-between text-xs text-[#5B6B86]">
                <span className="font-mono font-bold text-[#1E3A9A]">{eng.index}</span>
                <span>{eng.status}</span>
              </div>
              <h3 className="mt-2 font-display text-base font-bold text-[#172033]">{eng.name}</h3>
              <p className="mt-2 text-sm leading-relaxed text-[#5B6B86]">{eng.summary}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Epistemic Rigor */}
      <section
        id="epistemic"
        className="mx-auto max-w-[1280px] border-t border-[#D8E6FB] px-6 py-12"
      >
        <h2 className="font-display text-2xl font-bold text-[#172033]">
          Mandatory Epistemic Classification
        </h2>
        <p className="mt-2 max-w-2xl text-sm text-[#5B6B86]">
          Absolute zero physical, chemical, informational, and energetic footprint cannot be
          guaranteed by known physics and is modeled strictly as a theoretical boundary.
        </p>

        <div className="pz-card mt-6 divide-y divide-[#E4EEFD] overflow-hidden">
          {epistemicTiers.map((item) => (
            <div key={item.tier} className="grid gap-2 p-4 md:grid-cols-12 md:items-center">
              <div className="font-mono text-xs font-semibold text-[#1E3A9A] md:col-span-4">
                {item.tier}
              </div>
              <div className="text-sm text-[#172033] md:col-span-8">{item.detail}</div>
            </div>
          ))}
        </div>
      </section>

      <footer className="border-t border-[#D8E6FB] bg-white/80 px-6 py-6 text-center text-xs text-[#5B6B86]">
        PACKAGE-ZERO · Programmable Materials & Transient Packaging Research Platform
      </footer>
    </div>
  );
}
