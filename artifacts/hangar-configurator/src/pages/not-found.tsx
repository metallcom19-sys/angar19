import React from 'react';
import { Link } from "wouter";
import { Button } from "@/components/ui/core";

export default function NotFound() {
  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center bg-background text-foreground">
      <h1 className="text-8xl font-display font-bold text-primary mb-4">404</h1>
      <h2 className="text-2xl font-bold mb-8">Страница не найдена</h2>
      <Link href="/" className="inline-block">
        <Button variant="primary" size="lg">Вернуться в конфигуратор</Button>
      </Link>
    </div>
  );
}
