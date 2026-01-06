import { useState, useRef, useCallback, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Camera, CameraOff, Check, Loader2, Download, RotateCcw, Trophy } from "lucide-react";
import { useMutation } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { motion, AnimatePresence } from "framer-motion";

import mexicoJersey from "@assets/image_1767721131063.png";
import alemaniaJersey from "@assets/image_1767721162919.png";
import canadaJersey from "@assets/image_1767721373705.png";
import usaJersey from "@assets/image_1767721407663.png";
import argentinaJersey from "@assets/image_1767721484368.png";

type AppState = "permission" | "ready" | "processing" | "result";

interface TaskStatus {
  id: string;
  label: string;
  status: "pending" | "active" | "completed";
}

interface TeamOption {
  value: string;
  label: string;
  jersey: string;
}

const TEAMS: TeamOption[] = [
  { value: "mexico", label: "México", jersey: mexicoJersey },
  { value: "alemania", label: "Alemania", jersey: alemaniaJersey },
  { value: "argentina", label: "Argentina", jersey: argentinaJersey },
  { value: "usa", label: "Estados Unidos", jersey: usaJersey },
  { value: "canada", label: "Canadá", jersey: canadaJersey },
];

const INITIAL_TASKS: TaskStatus[] = [
  { id: "capture", label: "Capturando foto de la cámara", status: "pending" },
  { id: "prompt", label: "Construyendo instrucciones para la IA", status: "pending" },
  { id: "transform", label: "Transformándote en leyenda del Mundial", status: "pending" },
  { id: "save", label: "Guardando tu foto épica", status: "pending" },
];

export default function Home() {
  const [appState, setAppState] = useState<AppState>("permission");
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [team, setTeam] = useState("");
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [generatedImage, setGeneratedImage] = useState<string | null>(null);
  const [tasks, setTasks] = useState<TaskStatus[]>(INITIAL_TASKS);
  const [error, setError] = useState<string | null>(null);
  const [isCameraLoading, setIsCameraLoading] = useState(false);
  const [isVideoReady, setIsVideoReady] = useState(false);
  
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const updateTask = useCallback((taskId: string, status: TaskStatus["status"]) => {
    setTasks(prev => prev.map(task => 
      task.id === taskId ? { ...task, status } : task
    ));
  }, []);

  const videoCallbackRef = useCallback((videoElement: HTMLVideoElement | null) => {
    if (videoElement && cameraStream) {
      videoRef.current = videoElement;
      videoElement.srcObject = cameraStream;
      
      const playAndCheck = async () => {
        try {
          await videoElement.play();
          
          const checkDimensions = () => {
            if (videoElement.videoWidth > 0 && videoElement.videoHeight > 0) {
              setIsVideoReady(true);
            } else {
              requestAnimationFrame(checkDimensions);
            }
          };
          checkDimensions();
        } catch (err) {
          console.error("Error playing video:", err);
          setError("No se pudo reproducir el video de la cámara.");
        }
      };
      
      playAndCheck();
    }
  }, [cameraStream]);

  const requestCameraPermission = useCallback(async () => {
    try {
      setError(null);
      setIsCameraLoading(true);
      setIsVideoReady(false);
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { 
          width: { ideal: 1280 },
          height: { ideal: 720 },
          facingMode: "user"
        } 
      });
      setCameraStream(stream);
      setAppState("ready");
    } catch (err) {
      console.error("Camera error:", err);
      setError("No se pudo acceder a la cámara. Por favor, permite el acceso a la cámara en tu navegador.");
    } finally {
      setIsCameraLoading(false);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (cameraStream) {
        cameraStream.getTracks().forEach(track => track.stop());
      }
    };
  }, [cameraStream]);

  const transformMutation = useMutation({
    mutationFn: async (imageData: string) => {
      const response = await apiRequest("POST", "/api/transform", {
        image: imageData,
        team: team || undefined,
      });
      return response.json();
    },
    onSuccess: (data) => {
      updateTask("save", "completed");
      setGeneratedImage(data.generatedImage);
      setAppState("result");
    },
    onError: (err) => {
      setError(err instanceof Error ? err.message : "Failed to transform image");
      setAppState("ready");
      setCapturedImage(null);
      setTasks(INITIAL_TASKS.map(t => ({ ...t, status: "pending" as const })));
    },
  });

  const captureAndTransform = useCallback(async () => {
    if (!videoRef.current || !canvasRef.current) {
      setError("No se pudo acceder a la cámara. Por favor, recarga la página.");
      return;
    }
    
    const video = videoRef.current;
    
    if (!video.videoWidth || !video.videoHeight || video.videoWidth === 0) {
      setError("El video aún no está listo. Por favor, espera un momento e intenta de nuevo.");
      return;
    }
    
    setAppState("processing");
    setTasks(INITIAL_TASKS.map(t => ({ ...t, status: "pending" as const })));
    setError(null);

    updateTask("capture", "active");
    
    await new Promise(resolve => setTimeout(resolve, 500));
    
    const canvas = canvasRef.current;
    const targetWidth = 768;
    const targetHeight = 1024;
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      setError("Error al procesar la imagen.");
      setAppState("ready");
      return;
    }
    
    const videoAspect = video.videoWidth / video.videoHeight;
    const targetAspect = targetWidth / targetHeight;
    
    let sourceX = 0;
    let sourceY = 0;
    let sourceWidth = video.videoWidth;
    let sourceHeight = video.videoHeight;
    
    if (videoAspect > targetAspect) {
      sourceWidth = video.videoHeight * targetAspect;
      sourceX = (video.videoWidth - sourceWidth) / 2;
    } else {
      sourceHeight = video.videoWidth / targetAspect;
      sourceY = (video.videoHeight - sourceHeight) / 2;
    }
    
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, targetWidth, targetHeight);
    const imageData = canvas.toDataURL("image/jpeg", 0.85);
    setCapturedImage(imageData);
    
    updateTask("capture", "completed");
    updateTask("prompt", "active");
    
    await new Promise(resolve => setTimeout(resolve, 400));
    updateTask("prompt", "completed");
    updateTask("transform", "active");
    
    transformMutation.mutate(imageData);
  }, [team, updateTask, transformMutation]);

  useEffect(() => {
    if (transformMutation.isPending) {
      const checkProgress = setInterval(() => {
        setTasks(prev => {
          const transformTask = prev.find(t => t.id === "transform");
          if (transformTask?.status === "active") {
            return prev;
          }
          return prev;
        });
      }, 500);
      return () => clearInterval(checkProgress);
    }
  }, [transformMutation.isPending]);

  useEffect(() => {
    if (transformMutation.isSuccess) {
      updateTask("transform", "completed");
      updateTask("save", "active");
      setTimeout(() => {
        updateTask("save", "completed");
      }, 300);
    }
  }, [transformMutation.isSuccess, updateTask]);

  const handleDownload = useCallback(() => {
    if (!generatedImage) return;
    const link = document.createElement("a");
    link.href = generatedImage;
    link.download = `worldcup-legend-${Date.now()}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, [generatedImage]);

  const handleRetry = useCallback(() => {
    setAppState("ready");
    setCapturedImage(null);
    setGeneratedImage(null);
    setTasks(INITIAL_TASKS);
    setError(null);
  }, []);

  return (
    <div className="min-h-screen bg-background">
      <div className="relative w-full h-[30vh] md:h-[35vh] tv-hero-height overflow-hidden">
        <div 
          className="absolute inset-0 bg-cover bg-center"
          style={{
            backgroundImage: `url('https://images.unsplash.com/photo-1540747913346-19e32dc3e97e?w=1920&q=80')`,
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-background via-background/60 to-transparent" />
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            <div className="flex items-center justify-center gap-3 tv-gap mb-4">
              <Trophy className="w-8 h-8 md:w-10 md:h-10 tv-icon-lg text-yellow-400" />
              <h1 className="font-display text-4xl md:text-6xl lg:text-7xl tv-text-hero text-white uppercase tracking-wide drop-shadow-lg">
                Leyenda del Mundial
              </h1>
              <Trophy className="w-8 h-8 md:w-10 md:h-10 tv-icon-lg text-yellow-400" />
            </div>
            <p className="text-white/80 text-lg md:text-xl tv-text-subtitle max-w-2xl mx-auto">
              Transfórmate en un momento épico del Mundial con magia de IA
            </p>
          </motion.div>
        </div>
      </div>

      <div className="max-w-4xl tv-container mx-auto px-4 py-8 md:py-12 -mt-16 relative z-10">
        <AnimatePresence mode="wait">
          {appState === "permission" && (
            <motion.div
              key="permission"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.3 }}
            >
              <Card className="overflow-visible">
                <CardContent className="p-8 md:p-12 tv-spacing-lg text-center">
                  <div className="w-20 h-20 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-6">
                    <Camera className="w-10 h-10 tv-icon-lg text-primary" />
                  </div>
                  <h2 className="font-display text-3xl md:text-4xl tv-text-heading uppercase mb-4">
                    Activa tu Cámara
                  </h2>
                  <p className="text-muted-foreground tv-text-body mb-8 max-w-md mx-auto">
                    Necesitamos acceso a tu cámara para capturar tu foto y transformarla en un momento épico del Mundial.
                  </p>
                  {error && (
                    <div className="bg-destructive/10 text-destructive rounded-md p-4 tv-spacing mb-6 tv-text-body">
                      <CameraOff className="w-5 h-5 tv-icon inline-block mr-2" />
                      {error}
                    </div>
                  )}
                  <Button 
                    size="lg" 
                    onClick={requestCameraPermission}
                    className="min-w-64 tv-button-lg tv-focus-ring"
                    disabled={isCameraLoading}
                    data-testid="button-enable-camera"
                  >
                    {isCameraLoading ? (
                      <>
                        <Loader2 className="w-5 h-5 tv-icon mr-2 animate-spin" />
                        Activando...
                      </>
                    ) : (
                      <>
                        <Camera className="w-5 h-5 tv-icon mr-2" />
                        Activar Cámara
                      </>
                    )}
                  </Button>
                </CardContent>
              </Card>
            </motion.div>
          )}

          {appState === "ready" && (
            <motion.div
              key="ready"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.3 }}
              className="space-y-6"
            >
              <Card className="overflow-hidden">
                <div className="aspect-[3/4] bg-black relative">
                  <video
                    ref={videoCallbackRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover"
                    style={{ transform: 'scaleX(-1)' }}
                    data-testid="video-camera-preview"
                  />
                  {(!cameraStream || !isVideoReady) && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black">
                      <div className="text-center">
                        <Loader2 className="w-8 h-8 text-white animate-spin mx-auto mb-2" />
                        <p className="text-white/70 text-sm">Cargando cámara...</p>
                      </div>
                    </div>
                  )}
                  <div className="absolute inset-0 pointer-events-none border-4 border-transparent">
                    <div className="absolute top-4 left-4 w-12 h-12 border-l-4 border-t-4 border-white/50 rounded-tl-lg" />
                    <div className="absolute top-4 right-4 w-12 h-12 border-r-4 border-t-4 border-white/50 rounded-tr-lg" />
                    <div className="absolute bottom-4 left-4 w-12 h-12 border-l-4 border-b-4 border-white/50 rounded-bl-lg" />
                    <div className="absolute bottom-4 right-4 w-12 h-12 border-r-4 border-b-4 border-white/50 rounded-br-lg" />
                  </div>
                </div>
              </Card>

              <Card className="overflow-visible">
                <CardContent className="p-6 tv-spacing-lg space-y-4 tv-gap">
                  <div className="space-y-3 tv-gap">
                    <label className="text-sm tv-text-label font-medium">
                      Selecciona tu Selección
                    </label>
                    <div className="grid grid-cols-5 gap-3 tv-gap">
                      {TEAMS.map((teamOption) => (
                        <button
                          key={teamOption.value}
                          type="button"
                          onClick={() => setTeam(team === teamOption.value ? "" : teamOption.value)}
                          className={`relative p-3 rounded-md border-2 transition-all tv-focus-ring ${
                            team === teamOption.value 
                              ? "border-primary bg-primary/10" 
                              : "border-border hover-elevate"
                          }`}
                          data-testid={`button-team-${teamOption.value}`}
                        >
                          <img 
                            src={teamOption.jersey} 
                            alt={teamOption.label}
                            className="w-full aspect-square object-contain"
                          />
                          <span className="text-xs tv-text-label font-medium mt-2 block text-center truncate">
                            {teamOption.label}
                          </span>
                          {team === teamOption.value && (
                            <div className="absolute -top-2 -right-2 w-6 h-6 bg-primary rounded-full flex items-center justify-center">
                              <Check className="w-4 h-4 text-primary-foreground" />
                            </div>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>

                  {error && (
                    <div className="bg-destructive/10 text-destructive rounded-md p-4 tv-spacing tv-text-body">
                      {error}
                    </div>
                  )}

                  <Button 
                    size="lg" 
                    onClick={captureAndTransform}
                    className="w-full text-lg py-6 tv-button-lg tv-focus-ring"
                    disabled={!isVideoReady}
                    data-testid="button-capture"
                  >
                    {!isVideoReady ? (
                      <>
                        <Loader2 className="w-5 h-5 tv-icon mr-2 animate-spin" />
                        Cargando cámara...
                      </>
                    ) : (
                      <>
                        <Trophy className="w-5 h-5 tv-icon mr-2" />
                        ¡Saltar al Campo!
                      </>
                    )}
                  </Button>
                </CardContent>
              </Card>
            </motion.div>
          )}

          {appState === "processing" && (
            <motion.div
              key="processing"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.3 }}
              className="space-y-6"
            >
              <Card className="overflow-hidden">
                <div className="aspect-[3/4] bg-black relative">
                  {capturedImage && (
                    <img 
                      src={capturedImage} 
                      alt="Captured" 
                      className="w-full h-full object-cover"
                      data-testid="img-captured"
                    />
                  )}
                  <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                    <div className="w-16 h-16 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center">
                      <Loader2 className="w-8 h-8 text-white animate-spin" />
                    </div>
                  </div>
                </div>
              </Card>

              <Card className="overflow-visible">
                <CardContent className="p-6 tv-spacing-lg">
                  <h3 className="font-display text-xl tv-text-heading uppercase mb-6 text-center">
                    Transformando tu Foto
                  </h3>
                  <div className="space-y-4 tv-gap">
                    {tasks.map((task, index) => (
                      <motion.div
                        key={task.id}
                        initial={{ opacity: 0, x: -20 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: index * 0.1 }}
                        className="flex items-center gap-4 tv-gap"
                      >
                        <div className={`
                          w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 transition-colors duration-300
                          ${task.status === "completed" ? "bg-primary text-primary-foreground" : ""}
                          ${task.status === "active" ? "bg-primary/20 text-primary" : ""}
                          ${task.status === "pending" ? "bg-muted text-muted-foreground" : ""}
                        `}>
                          {task.status === "completed" && <Check className="w-4 h-4" />}
                          {task.status === "active" && <Loader2 className="w-4 h-4 animate-spin" />}
                          {task.status === "pending" && <span className="w-2 h-2 rounded-full bg-current" />}
                        </div>
                        <span className={`
                          text-sm tv-text-body transition-colors duration-300
                          ${task.status === "completed" ? "text-foreground" : ""}
                          ${task.status === "active" ? "text-foreground font-medium" : ""}
                          ${task.status === "pending" ? "text-muted-foreground" : ""}
                        `} data-testid={`text-task-${task.id}`}>
                          {task.label}
                        </span>
                      </motion.div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          )}

          {appState === "result" && generatedImage && (
            <motion.div
              key="result"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.4, ease: "easeOut" }}
              className="space-y-6"
            >
              <Card className="overflow-hidden">
                <div className="aspect-[3/4] bg-black relative">
                  <img 
                    src={generatedImage} 
                    alt="Your World Cup Moment" 
                    className="w-full h-full object-contain bg-black"
                    data-testid="img-result"
                  />
                </div>
              </Card>

              <Card className="overflow-visible">
                <CardContent className="p-6 tv-spacing-lg text-center space-y-6 tv-gap">
                  <div>
                    <h3 className="font-display text-2xl md:text-3xl tv-text-heading uppercase mb-2">
                      ¡Eres una Leyenda!
                    </h3>
                    <p className="text-muted-foreground tv-text-body">
                      Tu transformación está completa. ¡Descarga y comparte tu momento épico!
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-4 tv-gap justify-center">
                    <Button 
                      size="lg" 
                      onClick={handleDownload}
                      className="min-w-48 tv-button-lg tv-focus-ring"
                      data-testid="button-download"
                    >
                      <Download className="w-5 h-5 tv-icon mr-2" />
                      Descargar Foto
                    </Button>
                    <Button 
                      size="lg" 
                      variant="outline"
                      onClick={handleRetry}
                      className="min-w-48 tv-button-lg tv-focus-ring"
                      data-testid="button-retry"
                    >
                      <RotateCcw className="w-5 h-5 tv-icon mr-2" />
                      Intentar de Nuevo
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <canvas ref={canvasRef} className="hidden" />

      <footer className="py-8 text-center text-muted-foreground text-sm">
        <p>Potenciado por Generación de Imágenes con IA</p>
      </footer>
    </div>
  );
}
