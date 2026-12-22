import type { HTMLAttributes, TdHTMLAttributes, ThHTMLAttributes } from "react";
import { cn } from "@/lib/utils/utils";

// On small screens each row becomes a card, so the roles keep it a table for screen readers, and each cell shows the name of its column from `label`.
const cellStyles =
  "grid grid-cols-[7.5rem_minmax(0,1fr)] items-start gap-2 py-1 text-left font-normal wrap-anywhere before:text-muted-foreground before:content-[attr(data-label)] md:table-cell md:px-3 md:py-3 md:align-top md:before:content-none";

interface TableRowHeaderProps extends ThHTMLAttributes<HTMLTableCellElement> {
  label: string;
}

interface TableCellProps extends TdHTMLAttributes<HTMLTableCellElement> {
  label: string;
}

export const Table = ({ className, ...props }: HTMLAttributes<HTMLTableElement>) => (
  <table role="table" className={cn("block w-full border-collapse text-sm md:table", className)} {...props} />
);

export const TableCaption = ({ className, ...props }: HTMLAttributes<HTMLTableCaptionElement>) => (
  <caption
    className={cn("block pb-3 text-left text-muted-foreground md:table-caption", className)}
    {...props}
  />
);

export const TableHeader = ({ className, ...props }: HTMLAttributes<HTMLTableSectionElement>) => (
  <thead role="rowgroup" className={cn("hidden md:table-header-group", className)} {...props} />
);

export const TableBody = ({ className, ...props }: HTMLAttributes<HTMLTableSectionElement>) => (
  <tbody role="rowgroup" className={cn("block md:table-row-group", className)} {...props} />
);

export const TableRow = ({ className, ...props }: HTMLAttributes<HTMLTableRowElement>) => (
  <tr
    role="row"
    className={cn(
      "mb-3 block rounded-lg border bg-card px-3 py-2 md:mb-0 md:table-row md:rounded-none md:border-0 md:border-t md:bg-transparent",
      className,
    )}
    {...props}
  />
);

export const TableHead = ({ className, ...props }: ThHTMLAttributes<HTMLTableCellElement>) => (
  <th role="columnheader" scope="col" className={cn("px-3 py-2 text-left font-semibold", className)} {...props} />
);

export const TableRowHeader = ({ label, className, ...props }: TableRowHeaderProps) => (
  <th role="rowheader" scope="row" data-label={label} className={cn(cellStyles, "font-semibold before:font-normal", className)} {...props} />
);

export const TableCell = ({ label, className, ...props }: TableCellProps) => (
  <td role="cell" data-label={label} className={cn(cellStyles, className)} {...props} />
);
