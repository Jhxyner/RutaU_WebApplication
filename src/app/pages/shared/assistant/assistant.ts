import { DecimalPipe } from '@angular/common';
import { Component, computed, DestroyRef, effect, ElementRef, inject, signal, viewChild } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSnackBar } from '@angular/material/snack-bar';
import { AgentAction, AgentActionStatus, AgentActionType, AgentChatResponse, AgentTrip, AgentWelcome, ChatMessage } from '../../../core/model/agent.model';
import { AgentService } from '../../../core/services/agent.service';
import { AuthService } from '../../../core/services/auth.service';
import { TPipe, tr } from '../../../core/i18n';

interface Capability { icon: string; title: string; example: string; }

/** Qué puede hacer el agente según el rol (panel "¿Qué puedo hacer por ti?"). */
const USER_CAPS: Capability[] = [
  { icon: 'search', title: 'Buscar viajes', example: '¿Hay viajes de San Borja a la UPC mañana en la mañana?' },
  { icon: 'event_seat', title: 'Pedir un asiento', example: 'Pide un asiento en el viaje a UPC Villa de mañana' },
  { icon: 'today', title: 'Mis viajes y solicitudes', example: '¿Qué tengo mañana? ¿Me aceptaron?' },
  { icon: 'add_road', title: 'Publicar un viaje', example: 'Publica un viaje de Surco a la UPC mañana a las 7am con 3 asientos a 5 soles' },
  { icon: 'how_to_reg', title: 'Responder solicitudes', example: '¿Qué solicitudes tengo pendientes?' },
  { icon: 'event_busy', title: 'Cancelar', example: 'Cancela mi solicitud del viaje a UPC Villa porque ya no voy' },
  { icon: 'task_alt', title: 'Marcar viaje realizado', example: 'Marca como realizado mi viaje de hoy' },
  { icon: 'star', title: 'Calificar', example: 'Califica a Lucía con 5 estrellas, muy puntual' },
  { icon: 'directions_car', title: 'Mi vehículo', example: 'Registra mi auto Toyota Yaris rojo, placa ABC-123, 3 asientos' },
  { icon: 'workspace_premium', title: 'Reputación', example: '¿Cuál es mi reputación?' },
  { icon: 'notifications', title: 'Novedades', example: '¿Tengo notificaciones nuevas?' },
  { icon: 'schedule', title: 'Recomendar horario', example: '¿A qué hora me conviene publicar desde Surco?' },
  { icon: 'help', title: 'Dudas sobre RutaU', example: '¿Qué pasa si cancelo un viaje con pasajeros?' },
];
const ADMIN_CAPS: Capability[] = [
  { icon: 'trending_up', title: 'Rutas más pedidas', example: 'Resúmeme las rutas más pedidas de esta semana' },
  { icon: 'schedule', title: 'Horarios con más demanda', example: '¿Qué horarios tienen más demanda en la universidad?' },
  { icon: 'help', title: 'Dudas sobre RutaU', example: '¿Cómo funciona la moderación de reportes?' },
];

/** A qué pantalla llevar después de una acción hecha. */
const LINKS: Partial<Record<AgentActionType, { route: string; label: string }>> = {
  PUBLISH_TRIP: { route: '/conductor/viajes', label: 'Ver en Mis viajes' },
  ACCEPT_REQUEST: { route: '/conductor/viajes', label: 'Ver en Mis viajes' },
  REJECT_REQUEST: { route: '/conductor/viajes', label: 'Ver en Mis viajes' },
  CANCEL_TRIP: { route: '/conductor/viajes', label: 'Ver en Mis viajes' },
  COMPLETE_TRIP: { route: '/cuenta/historial', label: 'Ver en Historial' },
  REQUEST_SEAT: { route: '/pasajero/solicitudes', label: 'Ver en Mis solicitudes' },
  CANCEL_SEAT: { route: '/pasajero/solicitudes', label: 'Ver en Mis solicitudes' },
  RATE: { route: '/cuenta/historial', label: 'Ver en Historial' },
  VEHICLE: { route: '/conductor/vehiculo', label: 'Ver Mi vehículo' },
};

/** Texto de cada estado de una acción (US24). */
const STATUS: Record<AgentActionStatus, string> = {
  CONFIRMATION_REQUIRED: 'Pendiente de confirmación',
  DONE: 'Hecho',
  MISSING_DATA: 'Faltan datos',
  AMBIGUOUS: 'Varias coincidencias',
  NOT_FOUND: 'No encontrado',
  ERROR: 'No se pudo completar',
};

@Component({
  selector: 'app-assistant',
  imports: [TPipe, DecimalPipe, ReactiveFormsModule, RouterLink, MatCardModule, MatButtonModule, MatIconModule, MatFormFieldModule, MatInputModule],
  templateUrl: './assistant.html',
  styleUrl: './assistant.css',
})
export class Assistant {
  private readonly agent = inject(AgentService);
  private readonly auth = inject(AuthService);
  private readonly snack = inject(MatSnackBar);
  private readonly fb = inject(FormBuilder);
  private readonly log = viewChild<ElementRef<HTMLElement>>('log');

  readonly messages = this.agent.messages;
  readonly sending = signal(false);
  /** Voz: true mientras se graba el micrófono. */
  readonly recording = signal(false);
  readonly isAdmin = computed(() => this.auth.isAdmin());
  readonly caps = computed(() => (this.isAdmin() ? ADMIN_CAPS : USER_CAPS));
  /** Saludo con contexto que trae la API (null mientras carga o si falla). */
  readonly welcome = signal<AgentWelcome | null>(null);

  readonly form = this.fb.nonNullable.group({
    message: ['', [Validators.required, Validators.maxLength(1000)]],
  });

  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private player: HTMLAudioElement | null = null;

  constructor() {
    // Cada vez que llega un mensaje, baja al final de la conversación
    effect(() => {
      this.messages();
      this.sending();
      setTimeout(() => {
        const el = this.log()?.nativeElement;
        if (el) el.scrollTop = el.scrollHeight;
      });
    });
    // Saludo personalizado solo si la conversación está vacía
    if (this.messages().length === 0) this.loadWelcome();
    // Al salir de la pantalla: detiene el audio y el micrófono
    inject(DestroyRef).onDestroy(() => {
      this.player?.pause();
      if (this.recorder?.state === 'recording') this.recorder.stop();
    });
  }

  send(text?: string) {
    const message = (text ?? this.form.getRawValue().message).trim();
    if (!message || this.sending()) return;

    this.messages.update((list) => [...list, { from: 'user', text: message }]);
    this.form.reset();
    this.sending.set(true);

    this.agent.chat(message).subscribe({
      next: (r) => this.pushAgent(r),
      error: (e) => this.pushError(e),
    });
  }

  /** Envía el ejemplo de una sugerencia, traducido al idioma actual. */
  ask(c: Capability) {
    this.send(tr(c.example));
  }

  /** Botón de la tarjeta: pide el asiento por el asistente (luego se confirma con el botón). */
  requestSeat(t: AgentTrip) {
    this.send(`${tr('Solicita un asiento en el viaje')} #${t.id}: ${t.origin} → ${t.destination}, ${t.departure}`);
  }

  /** Enlace a la pantalla relacionada cuando la acción ya se hizo. */
  actionLink(a: AgentAction) {
    return a.status === 'DONE' ? (LINKS[a.type] ?? null) : null;
  }

  /** US24: Confirmar/Cancelar llaman directo a la API, sin pasar por el modelo. */
  answer(index: number, yes: boolean) {
    if (this.sending()) return;
    this.messages.update((list) => [
      ...list.map((m, i) => (i === index ? { ...m, answered: true } : m)),
      { from: 'user' as const, text: yes ? tr('Confirmar') : tr('Cancelar') },
    ]);
    this.sending.set(true);
    const call = yes ? this.agent.confirm() : this.agent.cancel();
    call.subscribe({
      next: (r) => this.pushAgent(r),
      error: (e) => this.pushError(e),
    });
  }

  // ==================== Voz ====================

  /** Primer clic: empieza a grabar. Segundo clic: detiene y envía. */
  async toggleMic() {
    if (this.recording()) {
      this.recorder?.stop();
      return;
    }
    if (this.sending()) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.chunks = [];
      this.recorder = new MediaRecorder(stream);
      this.recorder.ondataavailable = (e) => {
        if (e.data.size > 0) this.chunks.push(e.data);
      };
      this.recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());   // apaga el micrófono
        this.recording.set(false);
        const blob = new Blob(this.chunks, { type: this.recorder?.mimeType || 'audio/webm' });
        if (blob.size > 0) this.sendVoice(blob);
      };
      this.player?.pause();
      this.recorder.start();
      this.recording.set(true);
    } catch {
      this.snack.open(tr('No se pudo usar el micrófono. Revisa los permisos del navegador.'), tr('Cerrar'), { duration: 5000 });
    }
  }

  private sendVoice(blob: Blob) {
    this.sending.set(true);
    // Tu burbuja aparece de inmediato; luego se reemplaza por lo que dijiste
    this.messages.update((list) => [...list, { from: 'user', text: tr('Mensaje de voz…'), voice: true, pending: true }]);
    const index = this.messages().length - 1;

    this.agent.voice(blob).subscribe({
      next: (r) => {
        const audio = r.audio ? `data:audio/mpeg;base64,${r.audio}` : undefined;
        this.messages.update((list) => list.map((m, i) => (i === index ? { ...m, text: r.transcript, pending: false } : m)));
        this.pushAgent(r.response, audio);
        if (audio) this.play(audio);
      },
      error: (e) => {
        this.messages.update((list) => list.map((m, i) => (i === index ? { ...m, text: tr('Mensaje de voz'), pending: false } : m)));
        this.pushError(e);
      },
    });
  }

  /** Reproduce (o vuelve a reproducir) la respuesta hablada. */
  play(src: string) {
    this.player?.pause();
    this.player = new Audio(src);
    this.player.play().catch(() => undefined);
  }

  // ==================== Ayudantes ====================

  private pushAgent(r: AgentChatResponse, audio?: string) {
    this.messages.update((list) => [...list, { from: 'agent', text: r.message, trips: r.trips ?? [], action: r.action, audio }]);
    this.sending.set(false);
  }

  private pushError(e: { error?: { message?: string } }) {
    this.messages.update((list) => [
      ...list,
      { from: 'agent', text: e.error?.message ?? tr('El asistente no está disponible en este momento. Intenta de nuevo.'), error: true },
    ]);
    this.sending.set(false);
  }

  /** Solo el último mensaje del agente con una acción pendiente muestra los botones. */
  canAnswer(m: ChatMessage, index: number) {
    return m.action?.status === 'CONFIRMATION_REQUIRED' && !m.answered && index === this.messages().length - 1 && !this.sending();
  }

  statusLabel(s: AgentActionStatus) {
    return STATUS[s];
  }

  private loadWelcome() {
    this.agent.welcome().subscribe({
      next: (w) => this.welcome.set(w),
      error: () => this.welcome.set(null),
    });
  }

  newChat() {
    this.agent.reset().subscribe({
      next: () => {
        this.messages.set([]);
        this.loadWelcome();
      },
      error: (e) => this.snack.open(e.error?.message ?? tr('No se pudo reiniciar la conversación'), tr('Cerrar'), { duration: 4000 }),
    });
  }
}