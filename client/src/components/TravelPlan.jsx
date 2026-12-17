
import { useState } from "react";
import {
  Download,
  Copy,
  Check,
  Printer,
  Plane,
  Train,
  Hotel,
  Calendar,
  MapPin,
  Wallet,
  Lightbulb,
} from "lucide-react";

// Renders the structured travel plan and preserves the existing export and tab features.
export default function TravelPlan({ result, query, threadId, visible }) {
  const [copied, setCopied] = useState(false);
  const [activeTab, setActiveTab] = useState("all");

  if (!visible || !result) return null;

  const {
    flight_results,
    hotel_results,
    itinerary,
    final_response,
    final_plan,
    llm_calls,
  } = result;

  // Supports the structured object and falls back to parsing the JSON response from older API results.
  let plan = final_plan;

  if (!plan && final_response) {
    try {
      plan = JSON.parse(final_response);
    } catch {
      plan = null;
    }
  }

  const timestamp = new Date().toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });

  // Converts the structured plan into Markdown for copying and downloading.
  const createMarkdown = () => {
    if (!plan) {
      return `# Triply Travel Plan\n\n${final_response || "No structured plan available."}`;
    }

    const overview = plan.trip_overview || {};
    const transport = plan.transportation || {};
    const budget = plan.budget || {};

    return `# Triply Travel Plan

**Destination:** ${overview.destination || "Not available"}
**Duration:** ${overview.duration || "Not available"}
**Travelers:** ${overview.travelers || "Not available"}
**Generated:** ${timestamp}
**Session:** ${threadId}

## Trip Overview
${overview.summary || "Not available"}

## Transportation

### Flights
${(transport.flights || []).map((f) =>
  `- ${f.airline}: ${f.route}, ${f.departure} – ${f.arrival}, ${f.price}\n  Booking: ${f.booking_url}`
).join("\n") || "No flight options available."}

### Trains
${(transport.trains || []).map((t) =>
  `- ${t.name}: ${t.route}, ${t.duration}, ${t.price}\n  Booking: ${t.booking_url}`
).join("\n") || "No train options available."}

**Recommendation:** ${transport.recommendation || "Not available"}

## Hotels
${(plan.hotels || []).map((h) =>
  `- **${h.name}** — ${h.location}\n  Price: ${h.price}\n  Rating: ${h.rating}\n  Amenities: ${(h.amenities || []).join(", ")}`
).join("\n\n") || "No hotels available."}

## Day-by-Day Itinerary
${(plan.itinerary || []).map((day) =>
  `### Day ${day.day}: ${day.title}\n${(day.activities || []).map((a) => `- ${a}`).join("\n")}\nEstimated cost: ${day.estimated_cost}`
).join("\n\n") || "No itinerary available."}

## Budget
- Flight-based: ${budget.flight_based || "Not available"}
- Train-based: ${budget.train_based || "Not available"}
- Currency: ${budget.currency || "INR"}

## Travel Tips
${(plan.travel_tips || []).map((tip) => `- ${tip}`).join("\n")}

---
LLM Calls: ${llm_calls || 0}
Memory: Supabase PostgreSQL
`;
  };

  const markdownContent = createMarkdown();

  // Downloads the complete structured travel plan as a Markdown file.
  const handleDownload = () => {
    const blob = new Blob([markdownContent], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `triply_travel_plan_${Date.now()}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Copies the complete travel plan to the clipboard and briefly shows confirmation.
  const handleCopy = () => {
    navigator.clipboard.writeText(markdownContent);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  // Opens the browser print dialog so the user can print or save the plan as PDF.
  const handlePrint = () => {
    window.print();
  };

  const TABS = [
    { id: "all", label: "Full Plan" },
    { id: "transit", label: "Flights & Trains" },
    { id: "itinerary", label: "Day-by-Day" },
    { id: "hotels", label: "Hotels" },
  ];

  return (
    <section className="card-luxury p-6 sm:p-8 lg:p-10 mt-10 relative overflow-hidden animate-fade-in-up">
      <div className="flex flex-wrap items-center gap-4 sm:gap-6 mb-6 pb-6 border-b border-white/[0.08]">
        <StatChip label="Agents Deployed" value="4 Specialized" />
        <StatChip label="LLM Orchestrations" value={String(llm_calls || 4)} />
        <StatChip label="State Persistence" value="Supabase PostgreSQL" />
        <div className="ml-auto text-xs font-medium text-text-muted">
          Generated {timestamp}
        </div>
      </div>

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div>
          <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
            Your Curated Travel Blueprint
          </h2>
          <p className="text-xs sm:text-sm text-text-secondary mt-1">
            Persisted session{" "}
            <code className="text-cyan-300 font-mono text-xs px-2 py-0.5 rounded-md bg-dark-950/80 border border-white/10">
              {threadId}
            </code>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <ActionButton
            onClick={handleCopy}
            icon={copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
          >
            {copied ? "Copied to Clipboard" : "Copy Itinerary"}
          </ActionButton>

          <ActionButton onClick={handleDownload} icon={<Download className="h-4 w-4" />} accent>
            Download Markdown
          </ActionButton>

          <ActionButton onClick={handlePrint} icon={<Printer className="h-4 w-4" />}>
            Print / PDF
          </ActionButton>
        </div>
      </div>

      <div className="flex gap-2 pb-4 mb-6 border-b border-white/[0.08] overflow-x-auto">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`rounded-xl px-4 py-2 text-xs font-bold transition-all whitespace-nowrap ${
              activeTab === tab.id
                ? "bg-brand-500/20 text-brand-300 border border-brand-400/40 shadow-md shadow-brand-500/10"
                : "bg-white/[0.03] text-text-secondary hover:text-white hover:bg-white/[0.06] border border-white/[0.06]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {!plan ? (
        <div className="rounded-2xl border border-amber-500/20 bg-dark-950/50 p-5">
          <p className="text-amber-300 font-semibold">Structured plan unavailable.</p>
          <p className="text-sm text-text-secondary mt-2">
            The backend did not return a valid structured travel plan.
          </p>
          {final_response && (
            <pre className="mt-4 text-xs text-text-secondary whitespace-pre-wrap">
              {final_response}
            </pre>
          )}
        </div>
      ) : (
        <>
          {activeTab === "all" && <StructuredPlan plan={plan} />}
          {activeTab === "transit" && (
            <TransportationSection transportation={plan.transportation} />
          )}
          {activeTab === "itinerary" && (
            <ItinerarySection itinerary={plan.itinerary} />
          )}
          {activeTab === "hotels" && <HotelSection hotels={plan.hotels} />}
        </>
      )}

      <p className="text-[0.65rem] text-text-muted mt-6">
        Original query: {query} · LLM Calls: {llm_calls || 0}
      </p>
    </section>
  );
}

// Displays the complete structured travel plan in its respective sections.
function StructuredPlan({ plan }) {
  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-white/[0.06] bg-dark-950/50 p-5 sm:p-7">
        <SectionHeading icon={<MapPin />} title="Trip Overview" />
        <div className="grid sm:grid-cols-3 gap-4 mt-5">
          <InfoCard label="Destination" value={plan.trip_overview?.destination} />
          <InfoCard label="Duration" value={plan.trip_overview?.duration} />
          <InfoCard label="Travelers" value={plan.trip_overview?.travelers} />
        </div>
        <p className="text-sm leading-relaxed text-text-secondary mt-5">
          {plan.trip_overview?.summary || "No overview available."}
        </p>
      </section>

      <TransportationSection transportation={plan.transportation} />
      <HotelSection hotels={plan.hotels} />
      <ItinerarySection itinerary={plan.itinerary} />

      <section className="rounded-2xl border border-amber-500/15 bg-dark-950/50 p-5 sm:p-7">
        <SectionHeading icon={<Wallet />} title="Budget Summary" />
        <div className="grid sm:grid-cols-2 gap-4 mt-5">
          <InfoCard label="Flight-based Budget" value={plan.budget?.flight_based} />
          <InfoCard label="Train-based Budget" value={plan.budget?.train_based} />
        </div>
        <p className="text-xs text-text-muted mt-4">
          Currency: {plan.budget?.currency || "INR"}
        </p>
      </section>

      <section className="rounded-2xl border border-sky-500/15 bg-dark-950/50 p-5 sm:p-7">
        <SectionHeading icon={<Lightbulb />} title="Travel Tips" />
        <BulletList items={plan.travel_tips} />
      </section>
    </div>
  );
}

// Displays flight and train choices as separate transportation cards.
function TransportationSection({ transportation = {} }) {
  const flights = transportation.flights || [];
  const trains = transportation.trains || [];

  return (
    <section className="rounded-2xl border border-sky-500/15 bg-dark-950/50 p-5 sm:p-7">
      <SectionHeading
        icon={<Plane />}
        title="Flights & Train Transit Options"
      />

      <h4 className="text-sm font-bold text-sky-300 mt-6 mb-3 flex items-center gap-2">
        <Plane className="h-4 w-4" /> Flights
      </h4>

      {flights.length ? (
        <div className="grid lg:grid-cols-2 gap-4">
          {flights.map((flight, index) => (
            <div key={index} className="rounded-xl border border-white/[0.07] p-4">
              <p className="font-bold text-white">{flight.airline}</p>
              <p className="text-sm text-text-secondary mt-2">{flight.route}</p>
              <div className="grid grid-cols-2 gap-3 mt-4">
                <InfoCard label="Departure" value={flight.departure} />
                <InfoCard label="Arrival" value={flight.arrival} />
              </div>
              <p className="text-sm font-bold text-emerald-300 mt-4">
                {flight.price || "Price unavailable"}
              </p>
              <ExternalLink url={flight.booking_url} />
            </div>
          ))}
        </div>
      ) : (
        <EmptyState text="No flight options available." />
      )}

      <h4 className="text-sm font-bold text-amber-300 mt-7 mb-3 flex items-center gap-2">
        <Train className="h-4 w-4" /> Trains
      </h4>

      {trains.length ? (
        <div className="grid lg:grid-cols-2 gap-4">
          {trains.map((train, index) => (
            <div key={index} className="rounded-xl border border-white/[0.07] p-4">
              <p className="font-bold text-white">{train.name}</p>
              <p className="text-sm text-text-secondary mt-2">{train.route}</p>
              <InfoCard label="Duration" value={train.duration} />
              <p className="text-sm font-bold text-emerald-300 mt-4">
                {train.price || "Price unavailable"}
              </p>
              <ExternalLink url={train.booking_url} />
            </div>
          ))}
        </div>
      ) : (
        <EmptyState text="No train options available." />
      )}

      <div className="rounded-xl bg-white/[0.03] p-4 mt-6">
        <p className="text-xs uppercase tracking-wider text-text-muted font-semibold">
          Recommended option
        </p>
        <p className="text-sm text-white mt-2">
          {transportation.recommendation || "No recommendation available."}
        </p>
      </div>
    </section>
  );
}

// Displays each recommended hotel with its location, price, rating and amenities.
function HotelSection({ hotels = [] }) {
  return (
    <section className="rounded-2xl border border-emerald-500/15 bg-dark-950/50 p-5 sm:p-7">
      <SectionHeading icon={<Hotel />} title="Hotel Recommendations" />

      {hotels.length ? (
        <div className="grid lg:grid-cols-2 gap-4 mt-5">
          {hotels.map((hotel, index) => (
            <div key={index} className="rounded-xl border border-white/[0.07] p-4">
              <h4 className="font-bold text-white text-base">{hotel.name}</h4>
              <p className="text-sm text-text-secondary mt-2">{hotel.location}</p>
              <p className="text-sm font-bold text-emerald-300 mt-4">
                {hotel.price || "Price unavailable"}
              </p>
              <p className="text-xs text-text-muted mt-2">
                Rating: {hotel.rating || "Not available"}
              </p>
              {hotel.amenities?.length > 0 && (
                <BulletList items={hotel.amenities} />
              )}
              <ExternalLink url={hotel.booking_url} />
            </div>
          ))}
        </div>
      ) : (
        <EmptyState text="No hotel recommendations available." />
      )}
    </section>
  );
}

// Displays the itinerary as individual day cards with activities and estimated costs.
function ItinerarySection({ itinerary = [] }) {
  return (
    <section className="rounded-2xl border border-amber-500/15 bg-dark-950/50 p-5 sm:p-7">
      <SectionHeading icon={<Calendar />} title="Day-by-Day Schedule" />

      {itinerary.length ? (
        <div className="space-y-4 mt-5">
          {itinerary.map((day, index) => (
            <div key={index} className="rounded-xl border border-white/[0.07] p-4 sm:p-5">
              <div className="flex flex-wrap justify-between gap-3">
                <h4 className="font-bold text-white">
                  Day {day.day}: {day.title}
                </h4>
                <span className="text-xs text-amber-300 font-semibold">
                  {day.estimated_cost || "Cost unavailable"}
                </span>
              </div>
              <BulletList items={day.activities} />
            </div>
          ))}
        </div>
      ) : (
        <EmptyState text="No itinerary available." />
      )}
    </section>
  );
}

// Provides a consistent heading style for each structured plan section.
function SectionHeading({ icon, title }) {
  return (
    <h3 className="text-base font-bold text-white flex items-center gap-2">
      <span className="text-brand-300">{icon}</span>
      {title}
    </h3>
  );
}

// Displays a label and its corresponding value in a compact information card.
function InfoCard({ label, value }) {
  return (
    <div className="rounded-lg bg-white/[0.03] border border-white/[0.05] p-3">
      <p className="text-[0.65rem] uppercase tracking-wider text-text-muted">
        {label}
      </p>
      <p className="text-sm text-white font-medium mt-1">
        {value || "Not available"}
      </p>
    </div>
  );
}

// Renders an array of text items as a consistent bullet list.
function BulletList({ items = [] }) {
  if (!items.length) return null;

  return (
    <ul className="space-y-2 mt-4">
      {items.map((item, index) => (
        <li key={index} className="flex items-start gap-2 text-sm text-text-secondary">
          <span className="text-brand-400 mt-1">•</span>
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

// Displays a booking link only when the backend supplies a valid HTTP or HTTPS URL.
function ExternalLink({ url }) {
  if (!url || !/^https?:\/\//i.test(url)) return null;

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-block text-xs text-cyan-300 hover:text-cyan-200 underline mt-3"
    >
      View booking page
    </a>
  );
}

// Displays a consistent empty state when an agent has no reliable results.
function EmptyState({ text }) {
  return <p className="text-sm text-text-muted py-4">{text}</p>;
}

// Displays the existing statistics strip values.
function StatChip({ label, value }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-[0.6rem] font-medium text-text-muted uppercase tracking-wider">
        {label}
      </span>
      <span className="text-xs font-bold text-white bg-white/[0.04] px-2 py-0.5 rounded-md border border-white/[0.04]">
        {value}
      </span>
    </div>
  );
}

// Provides the existing reusable action button styling.
function ActionButton({ onClick, icon, children, accent }) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[0.7rem] font-semibold transition-all ${
        accent
          ? "border border-brand-400/25 bg-brand-500/10 text-brand-300 hover:bg-brand-500/15"
          : "border border-white/[0.06] bg-white/[0.03] text-text-secondary hover:bg-white/[0.06] hover:text-white"
      }`}
    >
      {icon}
      <span>{children}</span>
    </button>
  );
}
