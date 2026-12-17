import { paint } from './rushColors'
import '@fontsource/barlow-condensed/latin-700.css'
import '@fontsource/barlow-condensed/latin-800-italic.css'
import '@fontsource/barlow/latin-500.css'
import './style.css'
import './launch.css'
import { WebGLRenderer } from 'three'
import { portraits } from './portraits'
const app = document.getElementById('app')!
app.id = 'launch'
app.innerHTML = `
<h1>SU<span>R</span>GE</h1>
<p>Choisis ton mode de jeu</p>
<nav>
<a href="?strategy">
<div class="art"><img alt=""><img alt=""></div>
<small>Stratégie　 /　 1 – 3 joueurs</small>
<h2>Guerre des concessions</h2>
<p>Protège ton QG et détruis les deux QG adverses.</p>
<strong>Commander　→</strong>
</a>
<a class="rush-link" href="?rush">
<div class="art"><img alt=""><img alt=""></div>
<small>Action　 /　 1 – 30 joueurs</small>
<h2>Power Rush</h2>
<p>Rapporte 10 batteries à ta base en solo ou détruis le QG adverse en équipe.</p>
<strong>Piloter　→</strong>
</a>
</nav>`
const renderer = new WebGLRenderer({ alpha: true })
const draw = portraits(renderer)
const images = app.querySelectorAll('img')
images[0].src = draw(0, 'hq')
images[1].src = draw(0, 'worker')
images[2].src = draw(2, 'tank', paint[0])
images[3].src = draw(2, 'tank', paint[1])
renderer.dispose()
