import { useMDXComponents as getBlogMDXComponents } from 'nextra-theme-blog'
import Link from 'next/link'
import { DataTable, FactTable } from './app/data-table'
import {
  PointilleDemo,
  PointilleFigure,
  PointilleRondel,
  PointilleRondelRadius
} from './components/pointille'

const blogComponents = getBlogMDXComponents()

const plain = Tag =>
  function Plain(props) {
    return <Tag {...props} />
  }

// The theme opens a link to another site in a new tab and gives it an icon.
const PlainLink = props =>
  /^\/(?!\/)/.test(props.href) ? <Link {...props} /> : <a {...props} />

// A front matter date is a day with no time, which JavaScript reads as UTC.
const longDate = date =>
  new Date(date).toLocaleDateString('en', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC'
  })

const TagLinks = ({ tags }) =>
  tags.map((tag, i) => (
    <span key={tag}>
      {i > 0 && ', '}
      <Link href={`/tags/${tag}`}>{tag}</Link>
    </span>
  ))

// The facts of a post. A page with no date has none.
const postFacts = ({ author, date, readingTime, tags }) =>
  [
    ['Date', date && <time dateTime={date}>{longDate(date)}</time>],
    ['Author', author],
    ['Length', readingTime?.text],
    ['Tags', tags?.length > 0 && <TagLinks tags={tags} />]
  ].filter(([, value]) => value)

const Wrapper = ({ children, metadata }) => (
  <>
    <h1>{metadata.title}</h1>
    {metadata.date && <FactTable rows={postFacts(metadata)} />}
    {children}
  </>
)

export function useMDXComponents(components) {
  return {
    ...blogComponents,
    wrapper: Wrapper,
    a: PlainLink,
    // Tables of HTML 4.01, not the styled tables of the theme.
    table: DataTable,
    tr: plain('tr'),
    th: plain('th'),
    td: plain('td'),
    // The theme wraps <blockquote> in a GitHub-alert detector that assumes a
    // remark-generated child shape; raw-HTML blockquotes from the imported
    // WordPress-era posts break it. None of these posts use alert syntax, so
    // fall back to a plain blockquote (still styled by the theme's CSS).
    blockquote: props => <blockquote {...props} />,
    PointilleRondel,
    PointilleRondelRadius,
    PointilleFigure,
    PointilleDemo,
    ...components
  }
}
