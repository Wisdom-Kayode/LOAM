import { Icon } from '../components/Icon'
import type {
Idea
} from '../types'


export function TrashScreen({
  trashedIdeas,
  onRestore,
  onDeleteForever,
  onClose,
}: {
  trashedIdeas: Idea[]
  onRestore: (id: string) => void
  onDeleteForever: (id: string) => void
  onClose: () => void
}) {
  return (
    <>
      <section className="flex items-center justify-between">
        <div className="flex flex-col gap-gutter-xs">
          <span className="font-mono text-mono-sm uppercase text-light-error dark:text-dark-error">
            TRASH AREA · 14-DAY RETENTION
          </span>
          <h1 className="font-headline text-display-lg-mobile text-light-on-surface dark:text-dark-on-surface">Trash</h1>
        </div>
        <button
          type="button"
          className="tap-feedback px-gutter-md py-gutter-xs rounded-full border border-light-outline-variant font-label text-label-md"
          onClick={onClose}
        >
          Back
        </button>
      </section>

      <div className="p-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/60 text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
        <p>Deleted ideas are retained here for 14 days before being permanently removed.</p>
      </div>

      <div className="flex flex-col gap-3">
        {trashedIdeas.length === 0 ? (
          <div className="py-12 text-center text-light-on-surface-variant dark:text-dark-on-surface-variant">
            <Icon name="delete_outline" className="text-4xl mb-2 opacity-50" />
            <p className="font-body text-body-md">Your trash is empty.</p>
          </div>
        ) : (
          trashedIdeas.map((idea) => {
            const deletedTime = idea.deletedAt ? new Date(idea.deletedAt).getTime() : new Date().getTime()
            const daysLeft = Math.max(1, 14 - Math.floor((new Date().getTime() - deletedTime) / (1000 * 60 * 60 * 24)))

            return (
              <article
                key={idea.id}
                className="card card-elevated p-3 border-l-4 border-l-light-error flex flex-col gap-2"
              >
                <div className="flex items-center justify-between">
                  <span className="font-title text-title-md">{idea.title || 'Untitled idea'}</span>
                  <span className="font-mono text-[10px] uppercase text-light-error dark:text-dark-error">
                    Auto-purges in {daysLeft}d
                  </span>
                </div>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant line-clamp-2">
                  {idea.note}
                </p>
                <div className="pt-2 border-t border-light-outline-variant/40 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    className="btn-pill-sm text-light-primary dark:text-dark-primary border-light-primary"
                    onClick={() => onRestore(idea.id)}
                  >
                    Restore
                  </button>
                  <button
                    type="button"
                    className="btn-pill-sm text-light-error dark:text-dark-error border-light-error"
                    onClick={() => onDeleteForever(idea.id)}
                  >
                    Delete Forever
                  </button>
                </div>
              </article>
            )
          })
        )}
      </div>
    </>
  )
}
