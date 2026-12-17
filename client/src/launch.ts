import { paint } from './rushColors'
import '@fontsource/barlow-condensed/latin-700.css'
import '@fontsource/barlow-condensed/latin-800-italic.css'
import '@fontsource/barlow/latin-500.css'
import './style.css'
import './launch.css'
import './menuMotion.css'
import { WebGLRenderer } from 'three'
import { portraits } from './portraits'
import { applyTranslations, languagePicker, t } from './i18n/index.ts'
const app = document.getElementById('app')!
app.id = 'launch'
app.innerHTML = `
<h1>SU<span>R</span>GE</h1>
<p data-i18n="launch.choose"></p>
<nav>
<a href="?strategy">
<div class="art"><img alt=""><img alt=""></div>
<small data-i18n="launch.strategyMeta"></small>
<h2 data-i18n="page.brand"></h2>
<p data-i18n="launch.strategyDo"></p>
<strong data-i18n="launch.command"></strong>
</a>
<a class="rush-link" href="?rush">
<div class="art"><img alt=""><img alt=""></div>
<small data-i18n="launch.rushMeta"></small>
<h2>Power Rush</h2>
<p data-i18n="launch.rushDo"></p>
<strong data-i18n="launch.pilot"></strong>
</a>
</nav>
<div id="corner"><a id="shop" href="/shop.html">Shop</a></div>`
app.querySelector('#corner')!.append(languagePicker())
applyTranslations()
const renderer = new WebGLRenderer({ alpha: true })
const draw = portraits(renderer)
const images = app.querySelectorAll('img')
images[0].src = draw(0, 'hq')
images[1].src = draw(0, 'worker')
images[2].src = draw(0, 'mascot', paint[0])
images[3].src = draw(1, 'mascot', paint[1])
renderer.dispose()
