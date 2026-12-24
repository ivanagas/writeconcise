import 'bootstrap/dist/css/bootstrap.css'
import './app.css'
import { mount } from 'svelte'
import App from './App.svelte'
import { startAnalytics } from './lib/analytics'

startAnalytics()
mount(App, { target: document.getElementById('app')! })
