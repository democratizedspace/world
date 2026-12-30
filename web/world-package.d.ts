export type WorldMode = 'quest-preview' | 'immersive-preview';
export type WorldQuestId = 'welcome/howtodoquests' | 'energy/solar' | 'energy/charge-controller-setup';
export type SceneSelection = Readonly<{questId:WorldQuestId;itemId?:string}>;
export type AuthorizedProjection = Readonly<{
 schemaVersion:1;sessionId:string;revision:number;questId:WorldQuestId;
 status:'locked'|'available'|'active'|'completed';
 dialogueStepId?:string|null;
 items:readonly Readonly<{itemId:string;assetId:string;count:number;placement:'unresolved'}>[];
 scene?:Readonly<{homesteadAllowed:boolean;revealOcean:boolean;openDoors:readonly string[]}>|null;
}>;
export interface WorldHostAdapter {
 /** Atomically register and synchronously emit the initial full projection. */
 subscribe(notify:(snapshot:AuthorizedProjection)=>void,selection:SceneSelection):()=>void;
}
export interface WorldViewport {
 /** First resolved display outcome; offscreen passive loading waits for visibility. */
 readonly ready:Promise<'active'|'fallback'>;
 setScene(selection:SceneSelection):void;
 dispose():void;
}
export function mountWorld(container:HTMLElement,hostAdapter:WorldHostAdapter,options:Readonly<{
 mode:WorldMode;scene:SceneSelection;signal?:AbortSignal;
}>):WorldViewport;
