import { legacySessionRedirect, sessionForSlug } from './session-url';
import { DataStatusComponent } from './data-status';
import { AboutComponent } from './about';
import { inject } from '@angular/core';
import { HomeComponent } from './home';
import { Router, Routes } from '@angular/router';
import { MemberListComponent } from './member-list';
import { MemberDetailComponent } from './member-detail';
import { VoteListComponent } from './vote-list';
import { VoteDetailComponent } from './vote-detail';
import { DecisionDetailComponent } from './decision-detail';
import { DecisionListComponent } from './decision-list';
const pages: Routes = [
  {
    path: '',
    pathMatch: 'full',
    component: HomeComponent,
    canActivate: [
      (route) => {
        const router = inject(Router);
        return 'q' in route.queryParams || 'page' in route.queryParams
          ? router.createUrlTree(['/' + route.paramMap.get('session') + '/ledamoter'], {
              queryParams: route.queryParams,
            })
          : true;
      },
    ],
  },
  { path: 'ledamoter', component: MemberListComponent },
  { path: 'ledamot/:id', component: MemberDetailComponent },
  { path: 'voteringar', component: VoteListComponent },
  { path: 'votering/:id', component: VoteDetailComponent },
  { path: 'arenden', component: DecisionListComponent },
  { path: 'arende/:id', component: DecisionDetailComponent },
  { path: 'datastatus', component: DataStatusComponent },
  { path: 'om', component: AboutComponent },
];
export const routes: Routes = [
  {
    path: ':session',
    canMatch: [(_route, segments) => !!sessionForSlug(segments[0]?.path ?? '')],
    children: pages,
  },
  ...[
    '',
    'ledamoter',
    'ledamot/:id',
    'voteringar',
    'votering/:id',
    'arenden',
    'arende/:id',
    'datastatus',
    'om',
  ].map((path) => ({
    path,
    pathMatch: 'full' as const,
    component: HomeComponent,
    canActivate: [
      () => {
        const router = inject(Router);
        return router.parseUrl(
          legacySessionRedirect(
            router.getCurrentNavigation()?.extractedUrl.toString() ?? router.url,
          ) ?? '/2026-27',
        );
      },
    ],
  })),
  { path: '**', redirectTo: '2026-27' },
];
