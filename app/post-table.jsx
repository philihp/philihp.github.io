import Link from 'next/link'
import { DataTable } from './data-table'

export const PostTable = ({ posts }) => (
  <DataTable width="100%">
    <thead>
      <tr>
        <th scope="col">Date</th>
        <th scope="col" width="100%">
          Title
        </th>
      </tr>
    </thead>
    <tbody>
      {posts.map(({ route, frontMatter: { date, title } }) => (
        <tr key={route}>
          <td className="nowrap">
            <time dateTime={date}>
              <code>{date}</code>
            </time>
          </td>
          <td>
            <Link href={route}>{title}</Link>
          </td>
        </tr>
      ))}
    </tbody>
  </DataTable>
)
