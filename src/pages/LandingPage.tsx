import { ArrowRight, Layers } from 'lucide-react';
import { useState } from 'react';
import heroImage from '../assets/images/hero_transient_package_1795695793045.jpg';
import { useWorkspace } from '../context/WorkspaceContext';

export function LandingPage() {
  const { navigate, materials, experiments, models } = useWorkspace();
  const [imgError, setImgError] = useState(false);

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

  return (
    <div className="min-h-screen bg-[#F7F9FC] text-[#172033]">
      {/* Strict 3-Zone Header */}
      <header className="border-b border-[#E2E8F0] bg-white">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-6 px-6 py-4">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="font-display text-lg font-bold tracking-tight text-[#172033] whitespace-nowrap shrink-0"
          >
            PACKAGE-ZERO
          </button>

          <nav className="hidden items-center gap-6 text-sm font-medium text-[#64748B] md:flex">
            <a
              href="#hypothesis"
              className="transition-colors hover:text-[#172033] whitespace-nowrap shrink-0"
            >
              Research Scope
            </a>
            <a
              href="#engines"
              className="transition-colors hover:text-[#172033] whitespace-nowrap shrink-0"
            >
              Scientific Engines
            </a>
            <a
              href="#epistemic"
              className="transition-colors hover:text-[#172033] whitespace-nowrap shrink-0"
            >
              Epistemic Basis
            </a>
            <button
              type="button"
              onClick={() => navigate('/materials')}
              className="transition-colors hover:text-[#172033] whitespace-nowrap shrink-0"
            >
              Material Library
            </button>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => navigate('/dashboard')}
              className="rounded border border-[#0891B2] bg-[#0891B2] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0E7490] whitespace-nowrap shrink-0"
            >
              Open Workbench
            </button>
          </div>
        </div>
      </header>

      {/* Hero Split */}
      <section id="hypothesis" className="mx-auto max-w-[1280px] px-6 py-12 md:py-16">
        <div className="grid items-stretch gap-8 lg:grid-cols-12">
          <div className="flex flex-col justify-between lg:col-span-6">
            <div>
              <p className="font-mono text-xs font-semibold tracking-wider text-[#0891B2] uppercase">
                Computational Materials & Transient Packaging Research Platform
              </p>
              <h1 className="text-balance mt-3 font-display text-3xl font-bold leading-tight text-[#172033] md:text-5xl">
                Packaging investigated as a temporary, verifiable material state.
              </h1>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-[#64748B]">
                PACKAGE-ZERO models how protective structures can form on demand around physical
                cargo, withstand mechanical and thermal transit stresses, undergo controlled
                separation or transformation, and verify end-of-life mass conservation against
                calibrated analytical limits.
              </p>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => navigate('/designer')}
                className="flex items-center gap-2 rounded bg-[#0891B2] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0E7490] whitespace-nowrap shrink-0"
              >
                Launch 3D Package Designer
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => navigate('/verification')}
                className="rounded border border-[#E2E8F0] bg-white px-5 py-2.5 text-sm font-semibold text-[#172033] transition-colors hover:border-[#0891B2] hover:text-[#0891B2] whitespace-nowrap shrink-0"
              >
                Open Verification Lab
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative h-full min-h-[300px] overflow-hidden rounded-lg border border-[#E2E8F0] bg-white shadow-sm">
              {!imgError ? (
                <img
                  src={heroImage}
                  alt="Translucent programmable biopolymer shell with internal cellular lattice cradling an electronic sensor module"
                  onError={() => setImgError(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full min-h-[320px] flex-col items-center justify-center bg-[#F1F5F9] p-8 text-center">
                  <Layers className="mb-3 h-10 w-10 text-[#0891B2]" />
                  <p className="font-display text-base font-semibold text-[#172033]">
                    Transient Structural Lattice Prototype
                  </p>
                  <p className="mt-1 text-xs text-[#64748B]">
                    Multi-layer polymer shell · Cellular shock cushion · Transient sensor trace
                  </p>
                </div>
              )}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#172033]/85 via-[#172033]/45 to-transparent p-5">
                <div className="text-xs font-medium text-white">
                  Reference Architecture · Cellular Biopolymer Shell + Transient Mg–SiO2 Trace
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Claim-to-Proof Summary Strip */}
        <div className="mt-10 grid gap-4 border-t border-[#E2E8F0] pt-8 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
            <div className="text-xs font-medium text-[#64748B]">Documented Material Entries</div>
            <div className="mt-1 font-mono text-2xl font-bold text-[#172033] tabular-nums">
              {materials.length}
            </div>
            <div className="mt-1 text-xs text-[#64748B]">
              cPPA · PVA/MCC · Diels-Alder · Alginate · PLGA · Mg/SiO2
            </div>
          </div>
          <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
            <div className="text-xs font-medium text-[#64748B]">Registered Scientific Models</div>
            <div className="mt-1 font-mono text-2xl font-bold text-[#172033] tabular-nums">
              {models.length}
            </div>
            <div className="mt-1 text-xs text-[#64748B]">
              Explicit equations, validity domains & limitations
            </div>
          </div>
          <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
            <div className="text-xs font-medium text-[#64748B]">Mass Conservation Law</div>
            <div className="mt-1 font-mono text-sm font-semibold text-[#0891B2]">
              m₀ = m_rec + m_res + m_unacc
            </div>
            <div className="mt-1 text-xs text-[#64748B]">
              Strict gravimetric, LOD/LOQ & uncertainty propagation
            </div>
          </div>
          <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
            <div className="text-xs font-medium text-[#64748B]">Stored Research Protocols</div>
            <div className="mt-1 font-mono text-2xl font-bold text-[#172033] tabular-nums">
              {experiments.length}
            </div>
            <div className="mt-1 text-xs text-[#64748B]">
              Zero fabricated measurements; origin explicitly tagged
            </div>
          </div>
        </div>
      </section>

      {/* Five Interconnected Engines */}
      <section id="engines" className="mx-auto max-w-[1280px] border-t border-[#E2E8F0] px-6 py-12">
        <div className="max-w-2xl">
          <h2 className="font-display text-2xl font-bold text-[#172033]">
            Five Interconnected Computational & Verification Engines
          </h2>
          <p className="mt-2 text-sm text-[#64748B]">
            Design parameters propagate deterministically from 3D geometry formation through
            mechanical/thermal protection into kinetic transformation and analytical verification.
          </p>
        </div>

        <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {engines.map((eng) => (
            <div key={eng.index} className="rounded-lg border border-[#E2E8F0] bg-white p-5">
              <div className="flex items-center justify-between text-xs text-[#64748B]">
                <span className="font-mono font-semibold text-[#0891B2]">{eng.index}</span>
                <span>{eng.status}</span>
              </div>
              <h3 className="mt-2 font-display text-base font-bold text-[#172033]">{eng.name}</h3>
              <p className="mt-2 text-sm leading-relaxed text-[#64748B]">{eng.summary}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Epistemic Rigor */}
      <section id="epistemic" className="mx-auto max-w-[1280px] border-t border-[#E2E8F0] px-6 py-12">
        <h2 className="font-display text-2xl font-bold text-[#172033]">
          Mandatory Epistemic Classification
        </h2>
        <p className="mt-2 max-w-2xl text-sm text-[#64748B]">
          Absolute zero physical, chemical, informational, and energetic footprint cannot be
          guaranteed by known physics and is modeled strictly as a theoretical boundary.
        </p>

        <div className="mt-6 divide-y divide-[#E2E8F0] rounded-lg border border-[#E2E8F0] bg-white">
          {epistemicTiers.map((item) => (
            <div key={item.tier} className="grid gap-2 p-4 md:grid-cols-12 md:items-center">
              <div className="font-mono text-xs font-semibold text-[#0891B2] md:col-span-4">
                {item.tier}
              </div>
              <div className="text-sm text-[#172033] md:col-span-8">{item.detail}</div>
            </div>
          ))}
        </div>
      </section>

      <footer className="border-t border-[#E2E8F0] bg-white px-6 py-6 text-center text-xs text-[#64748B]">
        PACKAGE-ZERO · Programmable Materials & Transient Packaging Research Platform
      </footer>
    </div>
  );
}
