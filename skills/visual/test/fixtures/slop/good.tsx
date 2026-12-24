// Fast, honest UI: no tells here. Supercharge is fine in a comment.
export function Settings({ items }) {
  return (
    <form className="grid gap-4">
      <label htmlFor="email">Email</label>
      <input id="email" type="email" placeholder="Work email" />
      <button className="bg-teal-700 text-white transition-colors focus-visible:ring-2">Save</button>
      <h2 className="text-sm font-semibold">Members</h2>
      <blockquote><em className="font-serif italic">We ship on Fridays.</em></blockquote>
      <span className="text-sm text-muted">Last synced</span>
      <button className="text-sm disabled:opacity-40" disabled>Retry</button>
      <p>{items.length} members. Changes apply on the next sync.</p>
      <div className="fixed inset-0 bg-black/40 backdrop-blur-sm" role="presentation" />
      <div className="bg-gradient-to-b from-stone-50 to-stone-100" />
    </form>
  );
}
