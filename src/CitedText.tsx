import { web } from './model'
import type { WebLink } from './personal.mjs'
export function CitedText({ value, links = [] }: { value: string; links?: WebLink[] }) {
  return (
    <>
      {value.split(/(\[W\d+\])/g).map((part, i) => {
        const source = links[Number(/^\[W(\d+)\]$/.exec(part)?.[1]) - 1]
        if (!source || !web(source.url)) return part
        return (
          <a
            className="rv-citation"
            title={source.title}
            href={web(source.url)}
            key={i}
            target="_blank"
            rel="noopener noreferrer"
          >
            {part} {new URL(source.url).hostname.replace(/^www\./, '')}
          </a>
        )
      })}
    </>
  )
}

// Only provider annotations become external links. Render heading text as plain React children.
export function ResearchText({ value, links }: { value: string; links?: WebLink[] }) {
  return (
    <>
      {value.split('\n').map((line, index) => {
        const heading = /^(#{1,3})\s+(.+)/.exec(line)
        const text = <CitedText value={heading ? heading[2] : line} links={links} />
        if (heading)
          return (
            <div
              role="heading"
              aria-level={heading[1].length + 1}
              key={index}
              className="researchHeading"
            >
              {text}
            </div>
          )
        return <div key={index}>{line ? text : <br />}</div>
      })}
    </>
  )
}
