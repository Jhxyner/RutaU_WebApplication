import { Routes } from '@angular/router';
import { Assistant } from './assistant/assistant';
import { History } from './history/history';
import { Notifications } from './notifications/notifications';

export const SHARED_ROUTES: Routes = [
  { path: 'historial', component: History },
  { path: 'notificaciones', component: Notifications },
  { path: 'asistente', component: Assistant },   // US21-US24 - Asistente IA
];