import {sessionNavigation} from './session-routing';
import { SessionPickerComponent, selectedSession } from './session-picker';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { StockholmDatePipe } from './stockholm-date';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { switchMap, combineLatest } from 'rxjs';
import type { Overview } from '../../../../packages/shared-types/src/overview';
import { MemberService } from './member.service';
import { bindPageMetadata } from './page-metadata';
import { requestState, type RequestState } from './request-state';

@Component({
  selector: 'app-home',
  imports: [SessionPickerComponent, RouterLink, StockholmDatePipe, DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './home.html',
  styleUrl: './home.css',
})
export class HomeComponent {
 readonly paths=sessionNavigation();
  readonly session = selectedSession(inject(ActivatedRoute));
  private readonly service = inject(MemberService);
  private readonly reload = signal(0);
  readonly result = toSignal(
    combineLatest([toObservable(this.reload), inject(ActivatedRoute).queryParamMap, inject(ActivatedRoute).paramMap]).pipe(switchMap(() => requestState(this.service.overview()))),
    {
      initialValue: { status: 'loading' } as RequestState<Overview>,
    },
  );
  constructor() {
    bindPageMetadata(() => ({
      title: 'Utforska riksdagens beslut',
      description:
        'Utforska ledamöter, registrerade voteringar och beslutade betänkanden för valt riksmöte. Källänkade sammanställningar med tydlig täckning och metod.',
    }));
  }
  refresh() {
    this.reload.update((value) => value + 1);
  }
}
