import { GenericContainer, Wait } from 'testcontainers';

/** Any other piece, ready once its ports answer. */
export function startContainer(
  image: string,
  ports: number[],
  environment: Record<string, string> = {},
) {
  return new GenericContainer(image)
    .withExposedPorts(...ports)
    .withEnvironment(environment)
    .withWaitStrategy(Wait.forListeningPorts())
    .start();
}
