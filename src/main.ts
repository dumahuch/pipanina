import { mount } from 'svelte';
import './tokens.css';
import './app.css';
import AppView from './ui/App.svelte';
import { app } from './app.svelte';
import { listenComputerKeys } from './io/keys';

listenComputerKeys();
void app.start();
mount(AppView, { target: document.getElementById('app')! });
