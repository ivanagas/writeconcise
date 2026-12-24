import 'bootstrap/dist/css/bootstrap.css'
import '../../src/app.css'
import { mount } from 'svelte'
import Panel from './Panel.svelte'

mount(Panel, { target: document.getElementById('app')! })
