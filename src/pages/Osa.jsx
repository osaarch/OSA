import { useI18n } from '../i18n'
import { Frame, Reveal } from '../ui/Frame'
import { href } from '../router'
import { Arrow } from '../ui/Arrow'

export default function Osa({ go }) {
  const { profile: p, ui } = useI18n()
  return (
    <main className="page osa" aria-labelledby="osa-name">
      <div className="osa-grid">
        <Reveal as="figure" className="portrait" delay={0.05}>
          <div className="portrait-frame">
            <Frame src={p.portrait} alt={ui.portraitAlt} label="Portrait" eager />
          </div>
          {p.portraitCaption && <figcaption>{p.portraitCaption}</figcaption>}
        </Reveal>

        <div className="osa-text">
          <Reveal as="h1" id="osa-name" className="osa-name" delay={0.14}>
            {p.name}
          </Reveal>
          <Reveal as="p" className="osa-headline" delay={0.2}>
            {p.headline}
          </Reveal>
          <Reveal as="p" className="osa-identity" delay={0.26}>
            {p.identity}
          </Reveal>

          <section className="block">
            <Reveal as="h2" className="label">
              {ui.biography}
            </Reveal>
            {p.biography.map((t, i) => (
              <Reveal as="p" className="body" key={i} delay={0.05 * i}>
                {t}
              </Reveal>
            ))}
          </section>

          <section className="block">
            <Reveal as="h2" className="label">
              {ui.philosophy}
            </Reveal>
            {p.philosophy.paragraphs.map((t, i) => (
              <Reveal as="p" className="body" key={i} delay={0.05 * i}>
                {t}
              </Reveal>
            ))}
            <Reveal as="blockquote" className="statement">
              {p.philosophy.statement}
            </Reveal>
          </section>

          <section className="block">
            <Reveal as="h2" className="label">
              {ui.areas}
            </Reveal>
            <Reveal as="dl" className="details areas">
              {p.areas.map((a) => (
                <div key={a}>
                  <dd>{a}</dd>
                </div>
              ))}
            </Reveal>
          </section>

          <Reveal as="div" className="osa-foot">
            <a
              href={href('/works')}
              onClick={(e) => {
                e.preventDefault()
                go('/works')
              }}
              className="link-arrow"
            >
              {ui.viewWorks} <Arrow />
            </a>
            <a
              href={href('/courses')}
              onClick={(e) => {
                e.preventDefault()
                go('/courses')
              }}
              className="link-arrow"
            >
              {ui.viewCourses} <Arrow />
            </a>
          </Reveal>
          <section className="block osa-contact" id="contact">
            <Reveal as="h2" className="label">
              {ui.contact}
            </Reveal>
            <Reveal as="p" className="body contact-intro">
              {p.contactIntro}
            </Reveal>
            <Reveal as="ul" className="contact">
              {p.contact.map((c) => (
                <li key={c.href}>
                  <span>{c.label}</span>
                  <a
                    href={c.href}
                    target={c.href.startsWith('http') ? '_blank' : undefined}
                    rel="noreferrer"
                    dir={c.ltr || c.href.startsWith('mailto') || c.href.startsWith('http') ? 'ltr' : undefined}
                  >
                    {c.value}
                  </a>
                </li>
              ))}
            </Reveal>
          </section>
          <p className="site-foot">{ui.rights}</p>
        </div>
      </div>
    </main>
  )
}
