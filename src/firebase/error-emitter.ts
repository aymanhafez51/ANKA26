
type ErrorCallback = (error: any) => void;

class ErrorEmitter {
  private listeners: { [event: string]: ErrorCallback[] } = {};

  emit(event: string, error: any) {
    if (this.listeners[event]) {
      this.listeners[event].forEach((cb) => cb(error));
    }
  }

  on(event: string, cb: ErrorCallback) {
    if (!this.listeners[event]) {
      this.listeners[event] = [];
    }
    this.listeners[event].push(cb);
  }

  off(event: string, cb: ErrorCallback) {
    if (this.listeners[event]) {
      this.listeners[event] = this.listeners[event].filter((l) => l !== cb);
    }
  }
}

export const errorEmitter = new ErrorEmitter();
