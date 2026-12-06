import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map, startWith } from 'rxjs';
import { inject, Injectable } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { sessionFromUrl, sessionSlug } from './session-url';
@Injectable({ providedIn: 'root' })
export class SessionNavigation {
  private readonly router = inject(Router);
  readonly session = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map(() => sessionFromUrl(this.router.url)),
      startWith(sessionFromUrl(this.router.url)),
    ),
    { requireSync: true },
  );
  to(path: string, ...parts: unknown[]) {
    return ['/' + sessionSlug(this.session()) + (path === '/' ? '' : path), ...parts];
  }
  url(path: string) {
    return this.to(path)[0] as string;
  }
}
export const sessionNavigation = () => inject(SessionNavigation);
