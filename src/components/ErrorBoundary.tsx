import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

/**
 * Ловит ошибки рендера и не даёт приложению «схлопнуться» в пустой экран.
 * Данные журнала лежат в localStorage, поэтому перезагрузка ничего не теряет.
 */
export default class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Ошибка интерфейса журнала:', error, info.componentStack);
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleRetry = () => {
    this.setState({ error: null });
  };

  render() {
    const { error } = this.state;

    if (!error) return this.props.children;

    return (
      <div className="flex min-h-full items-center justify-center px-4 py-10">
        <div className="w-full max-w-lg rounded-lg border border-border bg-card p-8">
          <h1 className="text-[18px] font-semibold">Что-то пошло не так</h1>
          <p className="mt-2 text-[13px] text-muted-foreground">
            Интерфейс остановился из-за ошибки. Записи журнала не потеряны — они сохранены в
            браузере. Перезагрузите страницу, чтобы продолжить работу.
          </p>

          <pre className="mt-4 max-h-40 overflow-auto rounded-md bg-muted p-3 text-xs whitespace-pre-wrap text-danger">
            {error.message || 'Неизвестная ошибка'}
          </pre>

          <div className="mt-5 flex flex-wrap gap-2">
            <Button type="button" onClick={this.handleReload}>
              Перезагрузить страницу
            </Button>
            <Button type="button" variant="secondary" onClick={this.handleRetry}>
              Попробовать снова
            </Button>
          </div>
        </div>
      </div>
    );
  }
}
