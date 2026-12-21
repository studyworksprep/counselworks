// Kept independent of the snapshot so the staff client receives only this credit.
export function CdsCredit() {
  return (
    <span>
      Counselworks filtered Common Data Set extracts from{" "}
      <a className="underline" href="https://www.quadfile.org" target="_blank" rel="noopener noreferrer">Quadfile</a>
      {" "}(<a className="underline" href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>)
      {" "}and calculated section percentages.
    </span>
  );
}
