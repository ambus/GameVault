import { Injectable } from '@angular/core';
import { Account, Client, Functions, Realtime, Storage, TablesDB } from 'appwrite';
import { environment } from '../../../environments/environment';

/** Jeden klient Appwrite dla całej aplikacji. */
@Injectable({ providedIn: 'root' })
export class AppwriteService {
  readonly client = new Client()
    .setEndpoint(environment.appwrite.endpoint)
    .setProject(environment.appwrite.projectId);
  readonly account = new Account(this.client);
  readonly tables = new TablesDB(this.client);
  readonly storage = new Storage(this.client);
  readonly realtime = new Realtime(this.client);
  readonly functions = new Functions(this.client);
}
