import { sessionFromUrl, sessionSlug } from './session-url';
import { Component, inject } from '@angular/core';
import { ActivatedRoute, Router, RouterLink, NavigationEnd } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map, startWith } from 'rxjs';
import {
  SUPPORTED_SESSIONS,
  type Session,
} from '../../../../packages/shared-types/src/sessions';
export function selectedSession(_route: ActivatedRoute) {
  const router = inject(Router);
  return toSignal(
    router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map(() => sessionFromUrl(router.url)),
      startWith(sessionFromUrl(router.url)),
    ),
    { requireSync: true },
  );
}
@Component({
  selector: 'app-session-picker',
  imports: [RouterLink],
  template: `<nav aria-label="Välj riksmöte" class="session-picker">
    <span>Riksmöte:</span>
    @for (value of sessions; track value) {
      <a
        [routerLink]="switchTo(value)"
        [queryParams]="{ session: null, page: null, votesPage: null, voteChoice: null }"
        queryParamsHandling="merge"
        [attr.aria-current]="session() === value ? 'true' : null"
        >{{ value }}
        @if (value === '2026/27') {
          · aktuellt
        }
      </a>
    }
  </nav>`,
  styles: [
    `
      .session-picker {
        display: flex;
        flex-wrap: wrap;
        gap: 1rem;
        margin-block: 1rem;
      }
      .session-picker a {
        display: inline-flex;
        align-items: center;
        min-height: 44px;
      }
      .session-picker a[aria-current='true'] {
        font-weight: 700;
        text-decoration-thickness: 3px;
      }
    `,
  ],
})
export class SessionPickerComponent {
  private readonly router = inject(Router);
  switchTo(value: Session) {
    const parts = this.router.url.split('?')[0].split('/').filter(Boolean);
    parts[0] = sessionSlug(value);
    return ['/' + parts.join('/')];
  }
  readonly sessions = SUPPORTED_SESSIONS;
  readonly session = selectedSession(inject(ActivatedRoute));
}
