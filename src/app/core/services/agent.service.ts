import { inject, Service, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { AgentChatResponse, ChatMessage } from '../model/agent.model';

@Service()
export class AgentService {
  private readonly http = inject(HttpClient);
  private readonly api = `${environment.apiUrl}/agent`;

  /** La conversación visible se guarda aquí para no perderla al cambiar de pantalla. */
  readonly messages = signal<ChatMessage[]>([]);

  chat(message: string) {
    return this.http.post<AgentChatResponse>(`${this.api}/chat`, { message });
  }

  /** Nueva conversación: borra la memoria del agente en la API. */
  reset() {
    return this.http.delete<void>(`${this.api}/chat`);
  }
}