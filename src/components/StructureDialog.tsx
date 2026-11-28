import { ExternalLink } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { compoundUrl, structureUrl } from '../pubchem';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Идентификатор соединения в PubChem; без него структуру не показать. */
  cid: number | null;
  formula: string;
}

/**
 * Модальное окно с крупной 2D-структурой и ссылкой на страницу соединения в PubChem.
 * Открывается по клику на миниатюру в таблице реагентов и в блоке продукта.
 */
export default function StructureDialog({ open, onOpenChange, cid, formula }: Props) {
  const title = formula.trim() || 'Соединение';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Структура: {title}</DialogTitle>
          {cid === null ? (
            <DialogDescription>
              Идентификатор PubChem не найден — найдите вещество по CAS.
            </DialogDescription>
          ) : (
            <DialogDescription>PubChem CID {cid} · 2D-структура</DialogDescription>
          )}
        </DialogHeader>

        <div className="mt-3 flex min-h-[240px] items-center justify-center rounded-md border border-border bg-card p-2">
          {cid === null ? (
            <p className="px-4 text-center text-[13px] text-muted-foreground">
              Структура недоступна
            </p>
          ) : (
            <img
              src={structureUrl(cid, 400)}
              alt={`Структура ${title}`}
              className="max-h-[360px] w-auto object-contain"
            />
          )}
        </div>

        <DialogFooter>
          {cid !== null && (
            <Button asChild variant="secondary" size="sm">
              <a href={compoundUrl(cid)} target="_blank" rel="noreferrer noopener">
                <ExternalLink />
                Открыть в PubChem
              </a>
            </Button>
          )}
          <DialogClose asChild>
            <Button type="button" size="sm">
              Закрыть
            </Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
