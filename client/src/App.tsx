import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeProvider } from "@/components/theme-provider";
import { ThemeToggle } from "@/components/theme-toggle";
import NotFound from "@/pages/not-found";
import Home from "@/pages/home";
import Admin from "@/pages/admin";
import logoMilenium from "@assets/logo_milenium__1767722915570.png";
import logoKickoff from "@assets/logo_kickoff_milenium_2026_negro_1767734849863.jpg";

function Router() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/admin" component={Admin} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <TooltipProvider>
          <div className="fixed top-4 left-4 z-50">
            <img 
              src={logoKickoff} 
              alt="Kickoff Milenium 2026" 
              className="h-16 w-auto brightness-0 invert"
              data-testid="img-logo-kickoff"
            />
          </div>
          <div className="fixed top-4 right-4 z-50 flex items-center gap-3">
            <ThemeToggle />
            <img 
              src={logoMilenium} 
              alt="Milenium" 
              className="h-20 w-auto"
              data-testid="img-logo-milenium"
            />
          </div>
          <Toaster />
          <Router />
        </TooltipProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;
