import { inject, Service, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { AgentChatResponse, AgentVoiceResponse, AgentWelcome, ChatMessage } from '../model/agent.model';

@Service()
export class AgentService {
  private readonly http = inject(HttpClient);
  private readonly api = `${environment.apiUrl}/agent`;

  /** La conversación visible se guarda aquí para no perderla al cambiar de pantalla. */
  readonly messages = signal<ChatMessage[]>([]);

  chat(message: string) {
    return this.http.post<AgentChatResponse>(`${this.api}/chat`, { message });
  }

  /** Voz: envía la grabación y recibe texto + respuesta + audio. */
  voice(audio: Blob) {
    const ext = audio.type.includes('mp4') ? 'mp4' : audio.type.includes('ogg') ? 'ogg' : 'webm';
    const form = new FormData();
    form.append('audio', audio, `voz.${ext}`);
    return this.http.post<AgentVoiceResponse>(`${this.api}/voice`, form);
  }

  /** Saludo con contexto: solicitudes por responder, próximo viaje, novedades y sugerencias. */
  welcome() {
    return this.http.get<AgentWelcome>(`${this.api}/welcome`);
  }

  /** Nueva conversación: borra la memoria del agente en la API. */
  reset() {
    return this.http.delete<void>(`${this.api}/chat`);
  }

  /** US24: botón Confirmar, ejecuta la acción preparada por el agente. */
  confirm() {
    return this.http.post<AgentChatResponse>(`${this.api}/confirm`, {});
  }

  /** US24: botón Cancelar, descarta la acción preparada. */
  cancel() {
    return this.http.post<AgentChatResponse>(`${this.api}/cancel`, {});
  }
}