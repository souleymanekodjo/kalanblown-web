import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ToastsZone } from '@shared/ui/toasts';

@Component({
  selector: 'kb-root',
  imports: [RouterOutlet, ToastsZone],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<router-outlet /><kb-toasts />`,
})
export class App {}
