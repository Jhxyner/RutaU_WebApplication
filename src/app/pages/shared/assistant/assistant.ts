import { DecimalPipe } from '@angular/common';
import { Component, computed, effect, ElementRef, inject, signal, viewChild } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSnackBar } from '@angular/material/snack-bar';
import { AgentActionStatus, ChatMessage } from '../../../core/model/agent.model';
import { AgentService } from '../../../core/services/agent.service';
import { AuthService } from '../../../core/services/auth.service';
import { TPipe, tr } from '../../../core/i18n';

interface Capability { icon: string; title: string; example: string; }

/** Qué puede hacer el agente según el rol (panel "¿Qué puedo hacer por ti?"). */
const USER_CAPS: Capability[] = [
  { icon: 'search', title: 'Buscar viajes', example: '¿Hay viajes de San Borja a la UPC mañana en la mañana?' },
  { icon: 'schedule', title: 'Recomendar horario', example: '¿A qué hora me conviene publicar desde Surco?' },
  { icon: 'trending_up', title: 'Rutas más pedidas', example: 'Resúmeme las rutas más pedidas de esta semana' },
  { icon: 'add_road', title: 'Publicar un viaje', example: 'Publica un viaje de Surco a la UPC mañana a las 7am con 3 asientos a 5 soles' },
  { icon: 'how_to_reg', title: 'Responder solicitudes', example: '¿Qué solicitudes tengo pendientes?' },
];
const ADMIN_CAPS: Capability[] = [
  { icon: 'trending_up', title: 'Rutas más pedidas', example: 'Resúmeme las rutas más pedidas de esta semana' },
  { icon: 'schedule', title: 'Horarios con más demanda', example: '¿Qué horarios tienen más demanda en la universidad?' },
];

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
  readonly caps = computed(() => (this.auth.isAdmin() ? ADMIN_CAPS : USER_CAPS));

  readonly form = this.fb.nonNullable.group({
    message: ['', [Validators.required, Validators.maxLength(1000)]],
  });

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
  }

  send(text?: string) {
    const message = (text ?? this.form.getRawValue().message).trim();
    if (!message || this.sending()) return;

    this.messages.update((list) => [...list, { from: 'user', text: message }]);
    this.form.reset();
    this.sending.set(true);

    this.agent.chat(message).subscribe({
      next: (r) => {
        this.messages.update((list) => [...list, { from: 'agent', text: r.message, trips: r.trips ?? [], action: r.action }]);
        this.sending.set(false);
      },
      error: (e) => {
        this.messages.update((list) => [
          ...list,
          { from: 'agent', text: e.error?.message ?? tr('El asistente no está disponible en este momento. Intenta de nuevo.'), error: true },
        ]);
        this.sending.set(false);
      },
    });
  }

    /** Envía el ejemplo de una sugerencia, traducido al idioma actual. */
  ask(c: Capability) {
    this.send(tr(c.example));
  }

  /** US24: la acción solo se ejecuta si el usuario pulsa Confirmar. */
  answer(index: number, yes: boolean) {
    this.messages.update((list) => list.map((m, i) => (i === index ? { ...m, answered: true } : m)));
    this.send(yes ? tr('Sí, confirmo') : tr('No, cancela'));
  }

  /** Solo el último mensaje del agente con una acción pendiente muestra los botones. */
  canAnswer(m: ChatMessage, index: number) {
    return m.action?.status === 'CONFIRMATION_REQUIRED' && !m.answered && index === this.messages().length - 1 && !this.sending();
  }

  statusLabel(s: AgentActionStatus) {
    return STATUS[s];
  }

  newChat() {
    this.agent.reset().subscribe({
      next: () => this.messages.set([]),
      error: (e) => this.snack.open(e.error?.message ?? tr('No se pudo reiniciar la conversación'), tr('Cerrar'), { duration: 4000 }),
    });
  }
}