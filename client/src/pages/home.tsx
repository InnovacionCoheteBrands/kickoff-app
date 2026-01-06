import { useState, useRef, useCallback, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Camera, CameraOff, Check, Loader2, Download, RotateCcw, Trophy } from "lucide-react";
import { useMutation } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { motion, AnimatePresence } from "framer-motion";
import { COUNTRIES, COUNTRY_LABELS, type Country } from "@shared/schema";

import germanyJersey from "@assets/image_1767713874195.png";
import mexicoJersey from "@assets/Selección_Mexicana_1767713878968.jfif";
import spainJersey from "@assets/image_1767713903752.png";
import englandJersey from "@assets/image_1767713926554.png";
import argentinaJersey from "@assets/image_1767713949714.png";
import brazilJersey from "@assets/image_1767713992307.png";

const JERSEY_IMAGES: Record<Country, string> = {
  germany: germanyJersey,
  mexico: mexicoJersey,
  spain: spainJersey,
  england: englandJersey,
  argentina: argentinaJersey,
  brazil: brazilJersey,
};

type AppState = "permission" | "ready" | "processing" | "result";

interface TaskStatus {
  id: string;
  label: string;
  status: "pending" | "active" | "completed";
}

const INITIAL_TASKS: TaskStatus[] = [
  { id: "capture", label: "Capturando foto de la cámara", status: "pending" },
  { id: "prompt", label: "Construyendo instrucciones para la IA", status: "pending" },
  { id: "transform", label: "Transformándote en leyenda del Mundial", status: "pending" },
  { id: "save", label: "Guardando tu foto épica", status: "pending" },
];

export default function Home() {
  const [appState, setAppState] = useState<AppState>("permission");
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [generatedImage, setGeneratedImage] = useState<string | null>(null);
  const [tasks, setTasks] = useState<TaskStatus[]>(INITIAL_TASKS);
  const [error, setError] = useState<string | null>(null);
  const [isCameraLoading, setIsCameraLoading] = useState(false);
  const [isVideoReady, setIsVideoReady] = useState(false);
  const [selectedCountry, setSelectedCountry] = useState<Country | null>(null);
  
  const videoRef = useRef<HTMLVideoElement | null>(null);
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
    mutationFn: async ({ imageData, country }: { imageData: string; country: Country }) => {
      const response = await apiRequest("POST", "/api/transform", {
        image: imageData,
        country: country,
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

    if (!selectedCountry) {
      setError("Por favor, selecciona un país antes de capturar.");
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
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      setError("Error al procesar la imagen.");
      setAppState("ready");
      return;
    }
    
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0);
    const imageData = canvas.toDataURL("image/jpeg", 0.7);
    setCapturedImage(imageData);
    
    updateTask("capture", "completed");
    updateTask("prompt", "active");
    
    await new Promise(resolve => setTimeout(resolve, 400));
    updateTask("prompt", "completed");
    updateTask("transform", "active");
    
    transformMutation.mutate({ imageData, country: selectedCountry });
  }, [updateTask, transformMutation, selectedCountry]);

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
      <div className="relative w-full h-[40vh] md:h-[50vh] overflow-hidden">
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
            <div className="flex items-center justify-center gap-3 mb-4">
              <Trophy className="w-8 h-8 md:w-10 md:h-10 text-yellow-400" />
              <h1 className="font-display text-4xl md:text-6xl lg:text-7xl text-white uppercase tracking-wide drop-shadow-lg">
                Leyenda del Mundial
              </h1>
              <Trophy className="w-8 h-8 md:w-10 md:h-10 text-yellow-400" />
            </div>
            <p className="text-white/80 text-lg md:text-xl max-w-lg mx-auto">
              Transfórmate en un momento épico del Mundial con magia de IA
            </p>
          </motion.div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 py-8 md:py-12 -mt-16 relative z-10">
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
                <CardContent className="p-8 md:p-12 text-center">
                  <div className="w-20 h-20 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-6">
                    <Camera className="w-10 h-10 text-primary" />
                  </div>
                  <h2 className="font-display text-3xl md:text-4xl uppercase mb-4">
                    Activa tu Cámara
                  </h2>
                  <p className="text-muted-foreground mb-8 max-w-md mx-auto">
                    Necesitamos acceso a tu cámara para capturar tu foto y transformarla en un momento épico del Mundial.
                  </p>
                  {error && (
                    <div className="bg-destructive/10 text-destructive rounded-md p-4 mb-6">
                      <CameraOff className="w-5 h-5 inline-block mr-2" />
                      {error}
                    </div>
                  )}
                  <Button 
                    size="lg" 
                    onClick={requestCameraPermission}
                    className="min-w-64"
                    disabled={isCameraLoading}
                    data-testid="button-enable-camera"
                  >
                    {isCameraLoading ? (
                      <>
                        <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                        Activando...
                      </>
                    ) : (
                      <>
                        <Camera className="w-5 h-5 mr-2" />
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
                <div className="aspect-video bg-black relative">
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
                <CardContent className="p-6 space-y-6">
                  <div className="text-center space-y-2">
                    <h3 className="font-semibold text-lg">Selecciona tu Selección</h3>
                    <p className="text-sm text-muted-foreground">
                      Elige el país con el que quieres celebrar tu triunfo
                    </p>
                  </div>

                  <div className="grid grid-cols-3 md:grid-cols-6 gap-3">
                    {COUNTRIES.map((country) => (
                      <button
                        key={country}
                        onClick={() => setSelectedCountry(country)}
                        className={`
                          relative flex flex-col items-center gap-2 p-3 rounded-md transition-all duration-200
                          ${selectedCountry === country 
                            ? "ring-2 ring-primary bg-primary/10" 
                            : "hover-elevate active-elevate-2 bg-muted/50"
                          }
                        `}
                        data-testid={`button-country-${country}`}
                      >
                        <div className="w-16 h-16 md:w-20 md:h-20 rounded-md overflow-hidden bg-white flex items-center justify-center">
                          <img 
                            src={JERSEY_IMAGES[country]} 
                            alt={`${COUNTRY_LABELS[country]} jersey`}
                            className="w-full h-full object-contain"
                          />
                        </div>
                        <span className="text-xs font-medium text-center">
                          {COUNTRY_LABELS[country]}
                        </span>
                        {selectedCountry === country && (
                          <div className="absolute -top-1 -right-1 w-5 h-5 bg-primary rounded-full flex items-center justify-center">
                            <Check className="w-3 h-3 text-primary-foreground" />
                          </div>
                        )}
                      </button>
                    ))}
                  </div>

                  {error && (
                    <div className="bg-destructive/10 text-destructive rounded-md p-4 text-sm">
                      {error}
                    </div>
                  )}

                  <Button 
                    size="lg" 
                    onClick={captureAndTransform}
                    className="w-full text-lg py-6"
                    disabled={!isVideoReady || !selectedCountry}
                    data-testid="button-capture"
                  >
                    {!isVideoReady ? (
                      <>
                        <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                        Cargando cámara...
                      </>
                    ) : !selectedCountry ? (
                      <>
                        <Trophy className="w-5 h-5 mr-2" />
                        Selecciona un país primero
                      </>
                    ) : (
                      <>
                        <Trophy className="w-5 h-5 mr-2" />
                        ¡Celebrar con {COUNTRY_LABELS[selectedCountry]}!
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
                <div className="aspect-video bg-black relative">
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
                <CardContent className="p-6">
                  <h3 className="font-display text-xl uppercase mb-6 text-center">
                    Transformando tu Foto
                  </h3>
                  <div className="space-y-4">
                    {tasks.map((task, index) => (
                      <motion.div
                        key={task.id}
                        initial={{ opacity: 0, x: -20 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: index * 0.1 }}
                        className="flex items-center gap-4"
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
                          text-sm transition-colors duration-300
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
                <div className="aspect-video bg-black relative">
                  <img 
                    src={generatedImage} 
                    alt="Your World Cup Moment" 
                    className="w-full h-full object-contain bg-black"
                    data-testid="img-result"
                  />
                </div>
              </Card>

              <Card className="overflow-visible">
                <CardContent className="p-6 text-center space-y-6">
                  <div>
                    <h3 className="font-display text-2xl md:text-3xl uppercase mb-2">
                      ¡Eres una Leyenda!
                    </h3>
                    <p className="text-muted-foreground">
                      Tu transformación está completa. ¡Descarga y comparte tu momento épico!
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-4 justify-center">
                    <Button 
                      size="lg" 
                      onClick={handleDownload}
                      className="min-w-48"
                      data-testid="button-download"
                    >
                      <Download className="w-5 h-5 mr-2" />
                      Descargar Foto
                    </Button>
                    <Button 
                      size="lg" 
                      variant="outline"
                      onClick={handleRetry}
                      className="min-w-48"
                      data-testid="button-retry"
                    >
                      <RotateCcw className="w-5 h-5 mr-2" />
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
