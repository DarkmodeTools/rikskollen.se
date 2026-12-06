import { Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import {
  DEFAULT_SESSION,
  SUPPORTED_SESSIONS,
  type Session,
} from '../../../../packages/shared-types/src/sessions';
export function selectedSession(route: ActivatedRoute) {
  return toSignal(
    route.queryParamMap.pipe(
      map((params) => {
        const value = params.get('session') ?? DEFAULT_SESSION;
        return value; // Unsupported explicit URLs reach the API error state; never fall back silently.
      }),
    ),
    { initialValue: DEFAULT_SESSION },
  );
}
@Component({
  selector: 'app-session-picker',
  imports: [RouterLink],
  template: `<nav aria-label="Välj riksmöte" class="session-picker">
    <span>Riksmöte:</span>
    @for (value of sessions; track value) {
      <a
        [routerLink]="[]"
        [queryParams]="{ session: value, page: null, votesPage: null, voteChoice: null }"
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
      .session-picker a {display:inline-flex;align-items:center;min-height:44px;}
      .session-picker a[aria-current='true'] {
        font-weight: 700;
        text-decoration-thickness: 3px;
      }
    `,
  ],
})
export class SessionPickerComponent {
  readonly sessions = SUPPORTED_SESSIONS;
  readonly session = selectedSession(inject(ActivatedRoute));
}
