import { mount } from 'svelte';
import './core/styles/tokens.css';
import './core/styles/app.css';
import AppView from './App.svelte';
import { app } from './core/app.svelte';
import { listenComputerKeys } from './core/io/keys';

listenComputerKeys();
void app.start();
mount(AppView, { target: document.getElementById('app')! });
