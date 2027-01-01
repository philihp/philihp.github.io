import { getPosts, getTags } from '../../get-posts'
import { PostTable } from '../../post-table'

export async function generateStaticParams() {
  const tags = await getTags()
  return [...new Set(tags)].map(tag => ({ tag }))
}

export async function generateMetadata(props) {
  const { tag } = await props.params
  return {
    title: `Posts tagged “${decodeURIComponent(tag)}”`
  }
}

export default async function TagPage(props) {
  const { tag } = await props.params
  const decoded = decodeURIComponent(tag)
  const posts = (await getPosts()).filter(post =>
    (post.frontMatter.tags || []).includes(decoded)
  )

  return (
    <div data-pagefind-ignore="all">
      <h1>Posts tagged “{decoded}”</h1>
      <PostTable posts={posts} />
    </div>
  )
}
