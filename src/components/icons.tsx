import type { ImgHTMLAttributes } from "react";
import appIconEmblem from "@/assets/images/app_icon_emblem_1796669334502.jpg";
import { cn } from "@/lib/utils";

export const Icons = {
  logo: ({ className, ...props }: ImgHTMLAttributes<HTMLImageElement>) => (
    <img
      src={appIconEmblem.src}
      alt="Tessitore di Cronache"
      referrerPolicy="no-referrer"
      className={cn(
        "rounded-md object-cover border border-amber-500/45 shadow-sm shrink-0",
        className
      )}
      {...props}
    />
  ),
};
