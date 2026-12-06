import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { ActivatedRoute } from '@angular/router';
import { selectedSession } from './session-picker';
@Component({
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {readonly session=selectedSession(inject(ActivatedRoute)); readonly sessionLinks=()=>this.session()==='2025/26'?{}:{session:this.session()};}
