import { useState, useRef, useCallback, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Camera, CameraOff, Check, Loader2, Download, RotateCcw, Trophy, Sparkles, QrCode } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useMutation } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { motion, AnimatePresence } from "framer-motion";

import mexicoJersey from "@assets/image_1767721131063.png";
import alemaniaJersey from "@assets/image_1767721162919.png";
import canadaJersey from "@assets/image_1767721373705.png";
import usaJersey from "@assets/image_1767721407663.png";
import argentinaJersey from "@assets/image_1767721484368.png";
import heroBackground from "@assets/Captura_de_pantalla_2026-01-05_171649_1767734404707.png";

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
  
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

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
    <div className="min-h-screen bg-background relative">
      <div className="relative w-full h-[35vh] md:h-[40vh] tv-hero-height overflow-hidden">
        <div 
          className="absolute inset-0 bg-cover bg-center scale-110"
          style={{
            backgroundImage: `url(${heroBackground})`,
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-black/30 to-background" />
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="space-y-4"
          >
            <motion.div
              animate={{ rotate: [0, 5, -5, 0] }}
              transition={{ duration: 2, repeat: Infinity, repeatType: "reverse" }}
              className="inline-block"
            >
              <Sparkles className="w-12 h-12 md:w-16 md:h-16 tv-icon-lg text-yellow-300 mx-auto drop-shadow-lg" />
            </motion.div>
            <h1 className="font-display text-5xl md:text-7xl lg:text-8xl tv-text-hero text-white uppercase tracking-wider drop-shadow-[0_4px_20px_rgba(0,0,0,0.8)]">
              Leyenda del Mundial
            </h1>
            <div className="flex items-center justify-center gap-2">
              <div className="h-1 w-16 bg-gradient-to-r from-red-500 via-yellow-400 to-cyan-400 rounded-full" />
              <Trophy className="w-6 h-6 text-yellow-300" />
              <div className="h-1 w-16 bg-gradient-to-l from-red-500 via-yellow-400 to-cyan-400 rounded-full" />
            </div>
            <p className="text-white text-lg md:text-2xl tv-text-subtitle max-w-2xl mx-auto font-medium drop-shadow-lg">
              Vive la experiencia del Mundial con Milenium.
            </p>
          </motion.div>
        </div>
      </div>

      <div className="max-w-7xl tv-container mx-auto px-4 lg:px-8 py-8 md:py-12 -mt-20 relative z-10">
        <AnimatePresence mode="wait">
          {appState === "permission" && (
            <motion.div
              key="permission"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.3 }}
              className="max-w-2xl mx-auto"
            >
              <Card className="overflow-visible border-2 border-primary/20 shadow-xl">
                <CardContent className="p-8 md:p-12 tv-spacing-lg text-center">
                  <motion.div 
                    className="w-24 h-24 rounded-full bg-gradient-to-br from-red-500 via-yellow-400 to-cyan-400 flex items-center justify-center mx-auto mb-6 shadow-lg"
                    animate={{ scale: [1, 1.05, 1] }}
                    transition={{ duration: 2, repeat: Infinity }}
                  >
                    <div className="w-20 h-20 rounded-full bg-background flex items-center justify-center">
                      <Camera className="w-10 h-10 tv-icon-lg text-primary" />
                    </div>
                  </motion.div>
                  <h2 className="font-display text-3xl md:text-5xl tv-text-heading uppercase mb-4 bg-gradient-to-r from-red-500 via-yellow-500 to-cyan-500 bg-clip-text text-transparent">
                    Activa tu Cámara
                  </h2>
                  <p className="text-muted-foreground tv-text-body mb-8 max-w-md mx-auto text-lg">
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
                    className="min-w-64 tv-button-lg tv-focus-ring text-lg"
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
        </AnimatePresence>

        {appState !== "permission" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-start">
            <div className="lg:col-span-8 space-y-6">
              <AnimatePresence mode="wait">
                {appState === "ready" && (
                  <motion.div
                    key="ready"
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -20 }}
                    transition={{ duration: 0.3 }}
                    className="space-y-6"
                  >
                    <Card className="overflow-hidden border-4 border-gradient shadow-2xl relative">
                      <div className="absolute -inset-1 bg-gradient-to-r from-red-500 via-yellow-400 to-cyan-400 rounded-lg blur opacity-30" />
                      <div className="relative aspect-video bg-black">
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
                              <Loader2 className="w-8 h-8 text-cyan-400 animate-spin mx-auto mb-2" />
                              <p className="text-white/70 text-sm">Cargando cámara...</p>
                            </div>
                          </div>
                        )}
                        <div className="absolute inset-0 pointer-events-none">
                          <div className="absolute top-4 left-4 w-16 h-16 border-l-4 border-t-4 border-yellow-400/80 rounded-tl-xl" />
                          <div className="absolute top-4 right-4 w-16 h-16 border-r-4 border-t-4 border-red-500/80 rounded-tr-xl" />
                          <div className="absolute bottom-4 left-4 w-16 h-16 border-l-4 border-b-4 border-cyan-400/80 rounded-bl-xl" />
                          <div className="absolute bottom-4 right-4 w-16 h-16 border-r-4 border-b-4 border-green-500/80 rounded-br-xl" />
                        </div>
                      </div>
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
                      <div className="relative aspect-video bg-black">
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
                      <div className="relative aspect-video bg-black">
                        <img 
                          src={generatedImage} 
                          alt="Your World Cup Moment" 
                          className="w-full h-full object-contain bg-black"
                          data-testid="img-result"
                        />
                      </div>
                    </Card>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <div className="lg:col-span-4 space-y-6">
              <AnimatePresence mode="wait">
                {appState === "ready" && (
                  <motion.div
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -20 }}
                    transition={{ duration: 0.3 }}
                  >
                    <Card className="overflow-visible border-2 border-primary/20 h-full">
                      <CardContent className="p-6 lg:p-8 tv-spacing-lg space-y-6 lg:space-y-8 tv-gap">
                        <div className="space-y-4 lg:space-y-6 tv-gap">
                          <label className="text-base lg:text-lg tv-text-label font-bold uppercase tracking-wide flex items-center gap-2">
                            <Trophy className="w-5 h-5 lg:w-6 lg:h-6 text-yellow-500" />
                            Selecciona tu Selección
                          </label>
                          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-3 xl:grid-cols-3 gap-3 lg:gap-4 tv-gap">
                            {TEAMS.map((teamOption) => (
                              <motion.button
                                key={teamOption.value}
                                type="button"
                                onClick={() => setTeam(team === teamOption.value ? "" : teamOption.value)}
                                whileHover={{ scale: 1.05 }}
                                whileTap={{ scale: 0.95 }}
                                className={`relative p-3 lg:p-4 rounded-lg border-2 transition-all tv-focus-ring ${
                                  team === teamOption.value 
                                    ? "border-primary bg-gradient-to-br from-primary/20 to-yellow-500/20 shadow-lg" 
                                    : "border-border hover-elevate bg-card"
                                }`}
                                data-testid={`button-team-${teamOption.value}`}
                              >
                                <img 
                                  src={teamOption.jersey} 
                                  alt={teamOption.label}
                                  className="w-full h-16 lg:h-20 object-contain"
                                />
                                <span className="text-[10px] lg:text-xs tv-text-label font-bold mt-2 block text-center truncate">
                                  {teamOption.label}
                                </span>
                                {team === teamOption.value && (
                                  <motion.div 
                                    initial={{ scale: 0 }}
                                    animate={{ scale: 1 }}
                                    className="absolute -top-1 -right-1 w-6 h-6 lg:w-7 lg:h-7 bg-gradient-to-br from-red-500 to-yellow-400 rounded-full flex items-center justify-center shadow-lg"
                                  >
                                    <Check className="w-3 h-3 lg:w-4 lg:h-4 text-white" />
                                  </motion.div>
                                )}
                              </motion.button>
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
                          className="w-full text-xl lg:text-2xl py-8 lg:py-10 tv-button-lg tv-focus-ring font-bold uppercase tracking-wide"
                          disabled={!isVideoReady}
                          data-testid="button-capture"
                        >
                          {!isVideoReady ? (
                            <>
                              <Loader2 className="w-6 h-6 lg:w-7 lg:h-7 tv-icon mr-2 animate-spin" />
                              Cargando...
                            </>
                          ) : (
                            <>
                              <Sparkles className="w-6 h-6 lg:w-7 lg:h-7 tv-icon mr-2" />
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
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -20 }}
                    transition={{ duration: 0.3 }}
                  >
                    <Card className="overflow-visible border-2 border-primary/20 h-full">
                      <CardContent className="p-6 lg:p-8 tv-spacing-lg">
                        <h3 className="font-display text-xl lg:text-2xl tv-text-heading uppercase mb-6 lg:mb-8 text-center">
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
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -20 }}
                    transition={{ duration: 0.3 }}
                  >
                    <Card className="overflow-visible border-2 border-yellow-400/50 shadow-xl h-full">
                      <CardContent className="p-6 lg:p-8 tv-spacing-lg text-center space-y-6 lg:space-y-8 tv-gap">
                        <motion.div
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                        >
                          <div className="flex justify-center mb-4">
                            <motion.div
                              animate={{ rotate: [0, 10, -10, 0] }}
                              transition={{ duration: 1, repeat: Infinity }}
                            >
                              <Trophy className="w-16 h-16 lg:w-20 lg:h-20 text-yellow-400 drop-shadow-lg" />
                            </motion.div>
                          </div>
                          <h3 className="font-display text-3xl md:text-4xl lg:text-5xl tv-text-heading uppercase mb-2 bg-gradient-to-r from-red-500 via-yellow-400 to-cyan-500 bg-clip-text text-transparent">
                            ¡Eres una Leyenda!
                          </h3>
                          <p className="text-muted-foreground tv-text-body text-lg lg:text-xl">
                            Tu transformación está completa.
                          </p>
                        </motion.div>

                        <div className="flex flex-col items-center gap-4 lg:gap-6">
                          <div className="bg-white p-4 lg:p-6 rounded-lg shadow-lg">
                            <QRCodeSVG 
                              value={`${window.location.origin}/admin`}
                              size={140}
                              level="H"
                              data-testid="qr-code-admin"
                            />
                          </div>
                          <div className="flex items-center gap-2 text-muted-foreground">
                            <QrCode className="w-5 h-5" />
                            <p className="text-xs lg:text-sm">Escanea para descargar tu foto</p>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 gap-4 lg:gap-5 tv-gap justify-center">
                          <Button 
                            size="lg" 
                            onClick={handleDownload}
                            className="w-full tv-button-lg tv-focus-ring text-lg lg:text-xl lg:py-6 font-bold"
                            data-testid="button-download"
                          >
                            <Download className="w-5 h-5 lg:w-6 lg:h-6 tv-icon mr-2" />
                            Descargar Foto
                          </Button>
                          <Button 
                            size="lg" 
                            variant="outline"
                            onClick={handleRetry}
                            className="w-full tv-button-lg tv-focus-ring text-lg lg:text-xl lg:py-6"
                            data-testid="button-retry"
                          >
                            <RotateCcw className="w-5 h-5 lg:w-6 lg:h-6 tv-icon mr-2" />
                            Intentar de Nuevo
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        )}
      </div>

      <canvas ref={canvasRef} className="hidden" />

      <footer className="py-8 text-center">
        <div className="flex items-center justify-center gap-2 text-muted-foreground">
          <Sparkles className="w-4 h-4 text-yellow-500" />
          <p className="text-sm">Potenciado por Tecnología de COHETE BRANDS</p>
          <Sparkles className="w-4 h-4 text-cyan-500" />
        </div>
      </footer>
    </div>
  );
}
