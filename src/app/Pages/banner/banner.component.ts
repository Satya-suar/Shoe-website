import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { HeroParallaxDirective } from '../../Shared/hero-parallax.directive';

@Component({
  selector: 'app-banner',
  imports: [RouterLink, HeroParallaxDirective],
  templateUrl: './banner.component.html',
  styleUrl: './banner.component.css'
})
export class BannerComponent {

}