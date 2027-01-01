// A table of HTML 4.01: the `border` attribute gives the borders (html4.css).
export const DataTable = props => (
  <div className="table-scroll">
    <table border="1" {...props} />
  </div>
)

// Rows with a name at the left and a value at the right. A row is [name, value].
export const FactTable = ({ rows }) => (
  <DataTable>
    <tbody>
      {rows.map(([name, value]) => (
        <tr key={name}>
          <th scope="row">{name}</th>
          <td>{value}</td>
        </tr>
      ))}
    </tbody>
  </DataTable>
)
