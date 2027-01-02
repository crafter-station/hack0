import Link from "next/link";
import { EventList } from "@/components/event-list";
import { Globe } from "@/components/globe";
import { JsonLd } from "@/components/json-ld";
import { LaunchesCta } from "@/components/launches-cta";
import { OrgLogo } from "@/components/org-logo";
import { SiteHeader } from "@/components/site-header";
import { WorkshopBanner } from "@/components/workshop-banner";
import { eventSpots } from "@/lib/calendar";
import { communityIndex, mappedEvents, upcomingEvents } from "@/lib/catalog";
import { launchesPageUrl } from "@/lib/crafter-launches";
import { listedOrgs, ORG_TYPES } from "@/lib/ecosistema";
import { agendaFrom, faqJsonLd, homeFaq, WEBSITE_LD } from "@/lib/faq";
import { parseFilters, searchEvents } from "@/lib/search";
import { LUMA, ORGANIZATION_LD } from "@/lib/site";

export const revalidate = 60;

export default async function Home() {
  const [events, mapped, orgs, agenda, communities] = await Promise.all([
    upcomingEvents(60),
    mappedEvents(),
    listedOrgs(),
    searchEvents(parseFilters({})).then(agendaFrom),
    communityIndex(),
  ]);
  const faq = homeFaq(agenda, communities.length, orgs.length);
  // The most recognisable faces first: orgs with a logo, universities and funds before the long tail of startups.
  const faces = orgs.filter((o) => o.logoUrl && o.logoTone !== "light").slice(0, 14);
  const byType = ORG_TYPES.map((t) => ({ ...t, count: orgs.filter((o) => o.type === t.type).length })).filter((t) => t.count > 0);
  const spots = await eventSpots(mapped);
  return (
    <main>
      <JsonLd data={ORGANIZATION_LD} />
      <JsonLd data={WEBSITE_LD} />
      <JsonLd data={faqJsonLd(faq)} />
      <SiteHeader />

      <div className="hero">
        <div className="hero-copy">
          <h1>
            Eventos tech <br />
            en <em>LATAM.</em>
          </h1>
          <p>
            Mapeando el ecosistema tech de LATAM. Hackathones, conferencias, workshops y meetups de toda Latinoamérica, con sus comunidades,
            en un solo lugar.
          </p>
          <div className="actions">
            <a className="btn primary" href={LUMA}>
              Suscríbete al calendario
            </a>
            <a className="btn" href="#eventos">
              Explorar eventos
            </a>
          </div>
        </div>
        {spots.length > 0 && (
          <figure className="hero-globe">
            <Globe spots={spots} />
            <figcaption>
              <b>●</b> próximos · <span>●</span> realizados · {spots.length} lugares
            </figcaption>
          </figure>
        )}
      </div>

      {orgs.length > 0 && (
        <section id="ecosistema">
          <div className="label">
            <span>ecosistema</span> <b>{orgs.length}</b>
          </div>
          <Link href="/ecosistema" className="home-eco">
            <div className="home-eco-copy">
              <h2>Quién construye tech en LATAM</h2>
              <p>
                {byType.map((t) => `${t.count} ${t.plural.toLowerCase()}`).join(", ")}. En un mapa, con su web, su ciudad y si están
                contratando.
              </p>
              <span className="btn primary">Abrir el mapa</span>
            </div>
            <ul className="home-eco-faces" aria-hidden="true">
              {faces.map((o) => (
                <li key={o.slug}>
                  <OrgLogo org={o} size={44} square />
                </li>
              ))}
            </ul>
          </Link>
          <p className="chips home-eco-links">
            {byType.map((t) => (
              <Link key={t.type} href={`/ecosistema/peru/${t.segment}`}>
                {t.plural} en Perú <span>{t.count}</span>
              </Link>
            ))}
          </p>
        </section>
      )}

      <section id="eventos">
        <div className="label">
          <span>próximos eventos</span> <Link href="/eventos">ver todos y el archivo</Link>
        </div>
        <WorkshopBanner />
        {events && events.length > 0 ? (
          <EventList events={events} />
        ) : (
          <p className="empty">
            La agenda vive en <a href={LUMA}>luma.com/hack0</a>.
          </p>
        )}
      </section>

      <section id="organizadores">
        <div className="label">
          <span>organizadores</span>
        </div>
        <div className="workshop">
          <div>
            <h2>¿Organizas eventos tech?</h2>
            <p>Súmalos al calendario para que más gente se entere y el ecosistema tenga continuidad.</p>
          </div>
          <a className="btn primary" href={LUMA}>
            Subir evento
          </a>
        </div>
      </section>

      <section id="lanzamientos">
        <div className="label">
          <span>lanzamientos</span>
        </div>
        <LaunchesCta />
      </section>

      <section id="preguntas">
        <div className="label">
          <span>preguntas frecuentes</span>
        </div>
        <div className="faq">
          {faq.map((f) => (
            <div key={f.q}>
              <h3>{f.q}</h3>
              <p>{f.a}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="workshops">
        <div className="label">
          <span>workshops online</span> <Link href="/taste-hacking">taste hacking</Link>
        </div>
        <p className="soon">
          Workshops prácticos, en vivo y en español. El primero es <Link href="/taste-hacking">Taste hacking</Link>: desarma cualquier web,
          animación o video y reconstrúyelo con IA.
        </p>
      </section>

      <footer>
        <span>
          hack0 by <a href="https://crafter.run">Crafter Station</a>
        </span>{" "}
        <span>
          <Link href="/eventos">eventos</Link> · <Link href="/comunidades">comunidades</Link> · <Link href="/ecosistema">ecosistema</Link> ·{" "}
          <Link href="/about">about</Link> · <Link href="/brand">brand</Link> ·{" "}
          <a href={launchesPageUrl("hack0-footer")} target="_blank" rel="noopener noreferrer">
            lanzamientos
          </a>{" "}
          · <a href="https://github.com/crafter-station/hack0">github</a>
        </span>
      </footer>
    </main>
  );
}
