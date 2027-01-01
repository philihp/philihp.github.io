import { getPosts } from './get-posts'
import { PostTable } from './post-table'

export const metadata = {
  title: 'Posts'
}

const yearOf = post => post.frontMatter.date.slice(0, 4)

// [year, posts] for each year, the newest first.
const byYear = posts =>
  Object.entries(Object.groupBy(posts, yearOf)).toReversed()

export default async function HomePage() {
  const years = byYear(await getPosts())

  return (
    <div className="home" data-pagefind-ignore="all">
      <h1>Posts</h1>
      {years.map(([year, posts]) => (
        <section key={year}>
          <h2 id={`y${year}`}>{year}</h2>
          <PostTable posts={posts} />
        </section>
      ))}
      <p>
        subscribe <a href="/feed.xml">via RSS</a>
      </p>
    </div>
  )
}
